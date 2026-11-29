import { describe, expect, it } from 'vitest';
import {
  canCreateManualEntry,
  canCreateVoiceOrTextTurn,
  canManageCapture,
  canMutateEntry,
  canUndoLast,
  isAdminOrOwner,
} from '../../src/domain/permissions.js';

describe('permissions domain', () => {
  it('enforces 4-role matrix across actions', () => {
    expect(isAdminOrOwner('owner')).toBe(true);
    expect(isAdminOrOwner('admin')).toBe(true);
    expect(isAdminOrOwner('member')).toBe(false);
    expect(isAdminOrOwner('viewer')).toBe(false);

    for (const role of ['owner', 'admin', 'member'] as const) {
      expect(canCreateVoiceOrTextTurn(role)).toBe(true);
      expect(canCreateManualEntry(role)).toBe(true);
      expect(canUndoLast(role)).toBe(true);
    }

    expect(canCreateVoiceOrTextTurn('viewer')).toBe(false);
    expect(canCreateManualEntry('viewer')).toBe(false);
    expect(canUndoLast('viewer')).toBe(false);
  });

  it('restricts capture management strictly to creator', () => {
    expect(canManageCapture('m-1', 'm-1')).toBe(true);
    expect(canManageCapture('m-1', 'm-2')).toBe(false);
  });

  it('allows entry mutation by own creator (non-viewer) or admin/owner', () => {
    expect(canMutateEntry({ memberId: 'm-1', role: 'owner' }, 'm-2')).toBe(true);
    expect(canMutateEntry({ memberId: 'm-1', role: 'admin' }, 'm-2')).toBe(true);
    expect(canMutateEntry({ memberId: 'm-1', role: 'member' }, 'm-1')).toBe(true);
    expect(canMutateEntry({ memberId: 'm-1', role: 'member' }, 'm-2')).toBe(false);
    expect(canMutateEntry({ memberId: 'm-1', role: 'viewer' }, 'm-1')).toBe(false);
  });
});
