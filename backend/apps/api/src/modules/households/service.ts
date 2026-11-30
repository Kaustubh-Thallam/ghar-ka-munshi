import { randomInt } from 'node:crypto';
import {
  INVITE_CODE_ALPHABET,
  INVITE_CODE_LENGTH,
  type AuthSessionDTO,
  type CreateHouseholdInput,
  type HouseholdDTO,
  type HouseholdLookupDTO,
  type InvitePreviewDTO,
  type JoinHouseholdInput,
  type MemberDTO,
  type MemberRole,
} from '@gkm/shared';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { households, members } from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import { hashPin } from '../auth/pin.js';

const MAX_INVITE_GENERATION_ATTEMPTS = 8;

export interface PgErrorInfo {
  code: string;
  constraintName?: string;
}

export function requireDb(db: DbClient | null): DbClient {
  if (!db) {
    throw new AppError(
      'INTERNAL',
      'Database not configured. Start PostgreSQL (docker compose up) or set DATABASE_URL.',
      { statusCode: 503 },
    );
  }
  return db;
}

export function extractPgError(err: unknown): PgErrorInfo | null {
  let current: unknown = err;
  for (
    let depth = 0;
    depth < 5 && typeof current === 'object' && current !== null;
    depth += 1
  ) {
    const obj = current as {
      code?: unknown;
      constraint_name?: unknown;
      constraint?: unknown;
      cause?: unknown;
    };
    if (typeof obj.code === 'string') {
      const constraintName =
        typeof obj.constraint_name === 'string'
          ? obj.constraint_name
          : typeof obj.constraint === 'string'
            ? obj.constraint
            : undefined;
      return {
        code: obj.code,
        ...(constraintName !== undefined ? { constraintName } : {}),
      };
    }
    current = obj.cause;
  }
  return null;
}

export function isUniqueViolation(
  err: unknown,
  expectedConstraint?: string,
): boolean {
  const pgErr = extractPgError(err);
  if (!pgErr || pgErr.code !== '23505') {
    return false;
  }
  if (!expectedConstraint) {
    return true;
  }
  return pgErr.constraintName === expectedConstraint;
}

export function isMemberNameUniqueViolation(err: unknown): boolean {
  const pgErr = extractPgError(err);
  if (!pgErr || pgErr.code !== '23505') {
    return false;
  }
  return !pgErr.constraintName || pgErr.constraintName === 'members_hh_name_uq';
}

export function toHouseholdDTO(row: {
  id: string;
  name: string;
  inviteCode: string;
  timezone: string;
  gasCycleDays: number;
}): HouseholdDTO {
  return {
    id: row.id,
    name: row.name,
    inviteCode: row.inviteCode,
    timezone: row.timezone,
    gasCycleDays: row.gasCycleDays,
  };
}

export function toMemberDTO(row: {
  id: string;
  displayName: string;
  role: MemberRole;
  replyLanguage: string;
  fontScale: number;
  hasPin: boolean;
}): MemberDTO {
  return {
    id: row.id,
    displayName: row.displayName,
    role: row.role,
    replyLanguage: row.replyLanguage,
    fontScale: row.fontScale,
    hasPin: Boolean(row.hasPin),
  };
}

export function generateInviteCode(): string {
  let code = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
    code += INVITE_CODE_ALPHABET[randomInt(0, INVITE_CODE_ALPHABET.length)];
  }
  return code;
}

export async function createHousehold(
  db: DbClient,
  input: CreateHouseholdInput,
  defaultTimezone: string,
): Promise<AuthSessionDTO> {
  const pinHash = await hashPin(input.pin);

  for (let attempt = 0; attempt < MAX_INVITE_GENERATION_ATTEMPTS; attempt += 1) {
    const inviteCode = generateInviteCode();
    try {
      return await db.transaction(async (tx) => {
        const [householdRow] = await tx
          .insert(households)
          .values({
            name: input.householdName,
            inviteCode,
            timezone: defaultTimezone,
          })
          .returning({
            id: households.id,
            name: households.name,
            inviteCode: households.inviteCode,
            timezone: households.timezone,
            gasCycleDays: households.gasCycleDays,
          });

        if (!householdRow) {
          throw new AppError('INTERNAL', 'Failed to create household');
        }

        const [memberRow] = await tx
          .insert(members)
          .values({
            householdId: householdRow.id,
            displayName: input.displayName,
            role: 'owner',
            pinHash,
            replyLanguage: input.replyLanguage,
          })
          .returning({
            id: members.id,
            displayName: members.displayName,
            role: members.role,
            replyLanguage: members.replyLanguage,
            fontScale: members.fontScale,
            hasPin: sql<boolean>`(${members.pinHash} is not null)`,
          });

        if (!memberRow) {
          throw new AppError('INTERNAL', 'Failed to create household owner');
        }

        return {
          household: toHouseholdDTO(householdRow),
          member: toMemberDTO(memberRow),
        };
      });
    } catch (err) {
      if (isUniqueViolation(err, 'households_invite_code_unique')) {
        continue;
      }
      throw err;
    }
  }

  throw new AppError('INTERNAL', 'Unable to allocate unique invite code');
}

export async function getInvitePreview(
  db: DbClient,
  code: string,
): Promise<InvitePreviewDTO> {
  const [row] = await db
    .select({
      name: households.name,
      inviteCode: households.inviteCode,
    })
    .from(households)
    .where(and(eq(households.inviteCode, code), isNull(households.deletedAt)))
    .limit(1);

  if (!row) {
    throw new AppError('INVITE_INVALID', 'Invalid or expired invite code');
  }

  return {
    householdName: row.name,
    inviteCode: row.inviteCode,
  };
}

export async function joinHousehold(
  db: DbClient,
  input: JoinHouseholdInput,
): Promise<AuthSessionDTO> {
  const [householdRow] = await db
    .select({
      id: households.id,
      name: households.name,
      inviteCode: households.inviteCode,
      timezone: households.timezone,
      gasCycleDays: households.gasCycleDays,
    })
    .from(households)
    .where(and(eq(households.inviteCode, input.code), isNull(households.deletedAt)))
    .limit(1);

  if (!householdRow) {
    throw new AppError('INVITE_INVALID', 'Invalid or expired invite code');
  }

  const pinHash = input.pin !== undefined ? await hashPin(input.pin) : null;

  try {
    const [memberRow] = await db
      .insert(members)
      .values({
        householdId: householdRow.id,
        displayName: input.displayName,
        role: input.role,
        pinHash,
        replyLanguage: input.replyLanguage,
      })
      .returning({
        id: members.id,
        displayName: members.displayName,
        role: members.role,
        replyLanguage: members.replyLanguage,
        fontScale: members.fontScale,
        hasPin: sql<boolean>`(${members.pinHash} is not null)`,
      });

    if (!memberRow) {
      throw new AppError('INTERNAL', 'Failed to join household');
    }

    return {
      household: toHouseholdDTO(householdRow),
      member: toMemberDTO(memberRow),
    };
  } catch (err) {
    if (isMemberNameUniqueViolation(err)) {
      throw new AppError(
        'VALIDATION_ERROR',
        'A member with this display name already exists in this household',
        { details: { field: 'displayName' } },
      );
    }
    throw err;
  }
}

export async function lookupHousehold(
  db: DbClient,
  code: string,
): Promise<HouseholdLookupDTO> {
  const [householdRow] = await db
    .select({
      id: households.id,
      name: households.name,
      inviteCode: households.inviteCode,
    })
    .from(households)
    .where(and(eq(households.inviteCode, code), isNull(households.deletedAt)))
    .limit(1);

  if (!householdRow) {
    throw new AppError('INVITE_INVALID', 'Invalid or expired invite code');
  }

  const memberRows = await db
    .select({
      id: members.id,
      displayName: members.displayName,
      role: members.role,
      hasPin: sql<boolean>`(${members.pinHash} is not null)`,
    })
    .from(members)
    .where(and(eq(members.householdId, householdRow.id), isNull(members.deletedAt)))
    .orderBy(asc(members.createdAt), asc(members.id));

  return {
    household: {
      id: householdRow.id,
      name: householdRow.name,
      inviteCode: householdRow.inviteCode,
    },
    members: memberRows.map((row) => ({
      id: row.id,
      displayName: row.displayName,
      role: row.role,
      hasPin: Boolean(row.hasPin),
    })),
  };
}
