import { MEMBER_ROLES, type MemberRole } from '@gkm/shared';
import { and, eq, isNull } from 'drizzle-orm';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { jwtVerify, SignJWT } from 'jose';
import type { DbClient } from '../db/client.js';
import { households, members } from '../db/schema.js';
import { AppError } from '../lib/errors.js';

export const SESSION_COOKIE_NAME = 'gkm_session';
export const SESSION_MAX_AGE_SECONDS = 604_800; // 7 days
export const SESSION_COOKIE_PATH = '/api/v1';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AuthContext {
  memberId: string;
  householdId: string;
  role: MemberRole;
}

export type ActiveMemberVerifier = (
  memberId: string,
  householdId: string,
) => Promise<AuthContext | null>;

export interface AuthHelpers {
  signToken: (ctx: AuthContext) => Promise<string>;
  verifyToken: (token: string) => Promise<AuthContext | null>;
  setSessionCookie: (reply: FastifyReply, token: string) => void;
  clearSessionCookie: (reply: FastifyReply) => void;
  verifyActiveMember: ActiveMemberVerifier;
}

export interface AuthPluginOptions {
  jwtSecret: string;
  isProduction: boolean;
  crossSiteCookies?: boolean;
  secureCookies?: boolean;
  verifyActiveMember?: ActiveMemberVerifier;
}

declare module 'fastify' {
  interface FastifyRequest {
    ctx: AuthContext | null;
  }
  interface FastifyInstance {
    auth: AuthHelpers;
  }
}

export async function signSessionToken(
  jwtSecret: string,
  ctx: AuthContext,
): Promise<string> {
  const key = new TextEncoder().encode(jwtSecret);
  return new SignJWT({ hid: ctx.householdId, role: ctx.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(ctx.memberId)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(key);
}

export async function verifySessionToken(
  jwtSecret: string,
  token: string,
): Promise<AuthContext | null> {
  try {
    const key = new TextEncoder().encode(jwtSecret);
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] });
    const memberId = payload.sub;
    const householdId = payload.hid;
    const role = payload.role;

    if (typeof memberId !== 'string' || !UUID_RE.test(memberId)) {
      return null;
    }
    if (typeof householdId !== 'string' || !UUID_RE.test(householdId)) {
      return null;
    }
    if (typeof role !== 'string' || !MEMBER_ROLES.includes(role as MemberRole)) {
      return null;
    }

    return {
      memberId,
      householdId,
      role: role as MemberRole,
    };
  } catch {
    return null;
  }
}

export function setSessionCookie(
  reply: FastifyReply,
  token: string,
  secureCookies: boolean,
  crossSiteCookies = false,
): void {
  reply.setCookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: crossSiteCookies ? 'none' : 'lax',
    path: SESSION_COOKIE_PATH,
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: secureCookies || crossSiteCookies,
  });
}

export function clearSessionCookie(
  reply: FastifyReply,
  secureCookies: boolean,
  crossSiteCookies = false,
): void {
  reply.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: crossSiteCookies ? 'none' : 'lax',
    path: SESSION_COOKIE_PATH,
    secure: secureCookies || crossSiteCookies,
  });
}

export function createDbActiveMemberVerifier(db: DbClient): ActiveMemberVerifier {
  return async (memberId: string, householdId: string): Promise<AuthContext | null> => {
    const rows = await db
      .select({
        memberId: members.id,
        householdId: members.householdId,
        role: members.role,
      })
      .from(members)
      .innerJoin(households, eq(members.householdId, households.id))
      .where(
        and(
          eq(members.id, memberId),
          eq(members.householdId, householdId),
          isNull(members.deletedAt),
          isNull(households.deletedAt),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) {
      return null;
    }
    return {
      memberId: row.memberId,
      householdId: row.householdId,
      role: row.role,
    };
  };
}

export function extractTokenFromRequest(request: FastifyRequest): string | null {
  const cookieToken = request.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }
  const authHeader = request.headers.authorization;
  if (typeof authHeader === 'string') {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match?.[1] && match[1].trim().length > 0) {
      return match[1].trim();
    }
  }
  return null;
}

export async function requireAuth(request: FastifyRequest): Promise<void> {
  const token = extractTokenFromRequest(request);
  if (!token) {
    throw new AppError('UNAUTHENTICATED', 'Authentication required');
  }

  const claims = await request.server.auth.verifyToken(token);
  if (!claims) {
    throw new AppError('UNAUTHENTICATED', 'Invalid or expired session');
  }

  const active = await request.server.auth.verifyActiveMember(
    claims.memberId,
    claims.householdId,
  );
  if (!active) {
    throw new AppError('UNAUTHENTICATED', 'Session is no longer active');
  }

  request.ctx = active;
}

export function requireRole(...allowedRoles: MemberRole[]) {
  return async function roleGuard(request: FastifyRequest): Promise<void> {
    if (!request.ctx) {
      await requireAuth(request);
    }
    if (!request.ctx || !allowedRoles.includes(request.ctx.role)) {
      throw new AppError('FORBIDDEN', 'Insufficient permissions for this action');
    }
  };
}

export const requireWriteAccess = requireRole('owner', 'admin', 'member');
export const requireAdminOrOwner = requireRole('owner', 'admin');

export const authPlugin: FastifyPluginAsync<AuthPluginOptions> = async (
  fastify,
  opts,
) => {
  const verifyActiveMember: ActiveMemberVerifier =
    opts.verifyActiveMember ?? (async () => null);

  const crossSiteCookies = Boolean(opts.crossSiteCookies);
  const secureCookies = opts.secureCookies ?? (opts.isProduction || crossSiteCookies);

  fastify.decorateRequest('ctx', null);
  fastify.decorate('auth', {
    signToken: (ctx: AuthContext) => signSessionToken(opts.jwtSecret, ctx),
    verifyToken: (token: string) => verifySessionToken(opts.jwtSecret, token),
    setSessionCookie: (reply: FastifyReply, token: string) =>
      setSessionCookie(reply, token, secureCookies, crossSiteCookies),
    clearSessionCookie: (reply: FastifyReply) =>
      clearSessionCookie(reply, secureCookies, crossSiteCookies),
    verifyActiveMember,
  });
};

// Skip Fastify plugin encapsulation so request.ctx and fastify.auth apply across routes
(authPlugin as unknown as Record<symbol, boolean>)[Symbol.for('skip-override')] = true;
