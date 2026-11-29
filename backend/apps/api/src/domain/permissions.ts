import type { MemberRole } from '@gkm/shared';

export function isAdminOrOwner(role: MemberRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function canCreateVoiceOrTextTurn(role: MemberRole): boolean {
  return role !== 'viewer';
}

export function canCreateManualEntry(role: MemberRole): boolean {
  return role !== 'viewer';
}

export function canUndoLast(role: MemberRole): boolean {
  return role !== 'viewer';
}

export function canManageCapture(actorMemberId: string, captureMemberId: string): boolean {
  return actorMemberId === captureMemberId;
}

export function canMutateEntry(
  actor: { memberId: string; role: MemberRole },
  entryCreatedByMemberId: string,
): boolean {
  if (isAdminOrOwner(actor.role)) {
    return true;
  }
  if (actor.role === 'viewer') {
    return false;
  }
  return actor.memberId === entryCreatedByMemberId;
}
