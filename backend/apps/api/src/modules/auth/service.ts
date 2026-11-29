import {
  type AuthSessionDTO,
  type LoginInput,
  type MemberDTO,
  type MeResponseDTO,
  type UpdateMeInput,
} from '@gkm/shared';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { households, members } from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import type { AuthContext } from '../../plugins/auth.js';
import {
  isMemberNameUniqueViolation,
  requireDb,
  toHouseholdDTO,
  toMemberDTO,
} from '../households/service.js';
import { verifyPin } from './pin.js';

export async function loginMember(
  db: DbClient,
  input: LoginInput,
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
    .where(and(eq(households.id, input.householdId), isNull(households.deletedAt)))
    .limit(1);

  if (!householdRow) {
    throw new AppError('NOT_FOUND', 'Household or member not found');
  }

  const [memberRow] = await db
    .select({
      id: members.id,
      displayName: members.displayName,
      role: members.role,
      pinHash: members.pinHash,
      replyLanguage: members.replyLanguage,
      fontScale: members.fontScale,
    })
    .from(members)
    .where(
      and(
        eq(members.id, input.memberId),
        eq(members.householdId, householdRow.id),
        isNull(members.deletedAt),
      ),
    )
    .limit(1);

  if (!memberRow) {
    throw new AppError('NOT_FOUND', 'Household or member not found');
  }

  if (memberRow.pinHash !== null) {
    if (!input.pin) {
      throw new AppError('UNAUTHENTICATED', 'PIN is required for this member');
    }
    const valid = await verifyPin(input.pin, memberRow.pinHash);
    if (!valid) {
      throw new AppError('UNAUTHENTICATED', 'Invalid PIN');
    }
  }

  return {
    household: toHouseholdDTO(householdRow),
    member: toMemberDTO({
      id: memberRow.id,
      displayName: memberRow.displayName,
      role: memberRow.role,
      replyLanguage: memberRow.replyLanguage,
      fontScale: memberRow.fontScale,
      hasPin: memberRow.pinHash !== null,
    }),
  };
}

export async function getMe(db: DbClient, ctx: AuthContext): Promise<MeResponseDTO> {
  const [householdRow] = await db
    .select({
      id: households.id,
      name: households.name,
      inviteCode: households.inviteCode,
      timezone: households.timezone,
      gasCycleDays: households.gasCycleDays,
    })
    .from(households)
    .where(and(eq(households.id, ctx.householdId), isNull(households.deletedAt)))
    .limit(1);

  if (!householdRow) {
    throw new AppError('UNAUTHENTICATED', 'Household session is no longer valid');
  }

  const memberRows = await db
    .select({
      id: members.id,
      displayName: members.displayName,
      role: members.role,
      replyLanguage: members.replyLanguage,
      fontScale: members.fontScale,
      hasPin: sql<boolean>`(${members.pinHash} is not null)`,
    })
    .from(members)
    .where(and(eq(members.householdId, householdRow.id), isNull(members.deletedAt)))
    .orderBy(asc(members.createdAt), asc(members.id));

  const currentMember = memberRows.find((m) => m.id === ctx.memberId);
  if (!currentMember) {
    throw new AppError('UNAUTHENTICATED', 'Member session is no longer active');
  }

  return {
    household: toHouseholdDTO(householdRow),
    member: toMemberDTO(currentMember),
    members: memberRows.map(toMemberDTO),
  };
}

export async function updateMe(
  db: DbClient,
  ctx: AuthContext,
  input: UpdateMeInput,
): Promise<MemberDTO> {
  const updates: {
    displayName?: string;
    replyLanguage?: string;
    fontScale?: number;
    updatedAt: Date;
  } = {
    updatedAt: new Date(),
  };

  if (input.displayName !== undefined) {
    updates.displayName = input.displayName;
  }
  if (input.replyLanguage !== undefined) {
    updates.replyLanguage = input.replyLanguage;
  }
  if (input.fontScale !== undefined) {
    updates.fontScale = input.fontScale;
  }

  try {
    const [updated] = await db
      .update(members)
      .set(updates)
      .where(
        and(
          eq(members.id, ctx.memberId),
          eq(members.householdId, ctx.householdId),
          isNull(members.deletedAt),
        ),
      )
      .returning({
        id: members.id,
        displayName: members.displayName,
        role: members.role,
        replyLanguage: members.replyLanguage,
        fontScale: members.fontScale,
        hasPin: sql<boolean>`(${members.pinHash} is not null)`,
      });

    if (!updated) {
      throw new AppError('UNAUTHENTICATED', 'Member session is no longer active');
    }

    return toMemberDTO(updated);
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

export { requireDb };
