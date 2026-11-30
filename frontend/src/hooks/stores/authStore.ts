import { create } from "zustand";
import { setUnauthorizedHandler } from "@/api/client";
import { endpoints } from "@/api/endpoints";
import { usePrefsStore } from "./prefsStore";
import { useVoiceStore } from "./voiceStore";
import type { FamilyMember, Household } from "@/types/domain";

const LAST_HOUSEHOLD_KEY = "gkm-last-household";

interface AuthState {
  status: "loading" | "authenticated" | "anonymous";
  household: Household | null;
  member: FamilyMember | null;
  members: FamilyMember[];
  hydrateSession: () => Promise<void>;
  setSession: (household: Household, member: FamilyMember, members?: FamilyMember[]) => void;
  updateMember: (member: FamilyMember) => void;
  logout: () => Promise<void>;
}

export function getLastHouseholdPointer(): { householdCode: string; householdName: string } | null {
  try {
    const raw = localStorage.getItem(LAST_HOUSEHOLD_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveLastHouseholdPointer(household: Household) {
  try {
    localStorage.setItem(
      LAST_HOUSEHOLD_KEY,
      JSON.stringify({ householdCode: household.inviteCode, householdName: household.name }),
    );
  } catch {
    // Ignore storage errors
  }
}

export const useAuthStore = create<AuthState>((set, get) => {
  setUnauthorizedHandler(() => {
    const current = get().household;
    if (current) saveLastHouseholdPointer(current);
    set({ status: "anonymous", member: null });
  });

  return {
    status: "loading",
    household: null,
    member: null,
    members: [],

    hydrateSession: async () => {
      try {
        const me = await endpoints.getMe();
        saveLastHouseholdPointer(me.household);
        const prefs = usePrefsStore.getState();
        if (me.member.replyLanguage) {
          prefs.setReplyLanguage(me.member.replyLanguage);
        }
        if (
          me.member.fontScale === 100 ||
          me.member.fontScale === 125 ||
          me.member.fontScale === 150
        ) {
          prefs.setFontScale(me.member.fontScale);
        }
        set({
          status: "authenticated",
          household: me.household,
          member: me.member,
          members: me.members ?? [me.member],
        });
      } catch {
        set({ status: "anonymous", household: null, member: null, members: [] });
      }
    },

    setSession: (household, member, members) => {
      saveLastHouseholdPointer(household);
      useVoiceStore.getState().reset();
      const prefs = usePrefsStore.getState();
      if (member.replyLanguage) {
        prefs.setReplyLanguage(member.replyLanguage);
      }
      if (
        member.fontScale === 100 ||
        member.fontScale === 125 ||
        member.fontScale === 150
      ) {
        prefs.setFontScale(member.fontScale);
      }
      set((state) => ({
        status: "authenticated",
        household,
        member,
        members:
          members ??
          (state.members.some((m) => m.id === member.id)
            ? state.members.map((m) => (m.id === member.id ? member : m))
            : [...state.members, member]),
      }));
    },

    updateMember: (member) =>
      set((state) => ({
        member,
        members: state.members.map((m) => (m.id === member.id ? member : m)),
      })),

    logout: async () => {
      const current = get().household;
      if (current) saveLastHouseholdPointer(current);
      try {
        await endpoints.logout();
      } catch {
        // Always clear client session on sign out
      }
      useVoiceStore.getState().reset();
      usePrefsStore.getState().setReplyLanguage("auto");
      set({ status: "anonymous", member: null });
    },
  };
});
