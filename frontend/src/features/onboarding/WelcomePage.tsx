import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Home, KeyRound, Search, Sparkles, User, Users } from "lucide-react";
import { endpoints } from "@/api/endpoints";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toast";
import { getLastHouseholdPointer, useAuthStore } from "@/hooks/stores/authStore";
import { useLedgerStore } from "@/hooks/stores/ledgerStore";
import { usePrefsStore } from "@/hooks/stores/prefsStore";
import { SPOKEN_LANGUAGES, type FamilyMember, type Household } from "@/types/domain";

type TabMode = "create" | "join" | "signin";

function PinBoxes({
  value,
  onChange,
  label,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  label: string;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  const handleDigit = (idx: number, raw: string) => {
    const digit = raw.replace(/\D/g, "").slice(-1);
    const next = [...value];
    next[idx] = digit;
    onChange(next);
    if (digit && idx < 3) {
      refs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !value[idx] && idx > 0) {
      refs.current[idx - 1]?.focus();
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-deep-brown-800">{label}</p>
      <div className="grid grid-cols-4 gap-3 max-w-[260px]">
        {[0, 1, 2, 3].map((idx) => (
          <input
            key={idx}
            id={`pin-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx}`}
            name={`pin-${idx}`}
            ref={(el) => {
              refs.current[idx] = el;
            }}
            type="password"
            inputMode="numeric"
            maxLength={1}
            value={value[idx]}
            onChange={(e) => handleDigit(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            aria-label={`PIN digit ${idx + 1}`}
            className="h-14 w-full text-center text-2xl font-bold rounded-xl border-2 border-deep-brown-200 bg-cream-50 text-deep-brown-900 focus:border-saffron-500 focus:bg-white focus:ring-2 focus:ring-saffron-500/20"
          />
        ))}
      </div>
    </div>
  );
}

export function WelcomePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialTab = (params.get("tab") as TabMode) || "signin";
  const initialCode = params.get("code") || "";

  const { household, members, setSession } = useAuthStore();
  const refreshLedger = useLedgerStore((s) => s.refreshLedger);
  const { setReplyLanguage } = usePrefsStore();
  const lastHousehold = getLastHouseholdPointer();

  const [activeTab, setActiveTab] = useState<TabMode>(
    ["create", "join", "signin"].includes(initialTab) ? initialTab : "signin",
  );
  const [submitting, setSubmitting] = useState(false);
  const [loadingLookup, setLoadingLookup] = useState(false);
  const submitLockRef = useRef(false);
  const lookupSeqRef = useRef(0);
  const inFlightLookupCodeRef = useRef<string | null>(null);

  // Create form state
  const [householdName, setHouseholdName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [createLang, setCreateLang] = useState("auto");
  const [createPin, setCreatePin] = useState(["", "", "", ""]);

  // Join form state
  const [inviteCode, setInviteCode] = useState(initialCode.toUpperCase());
  const [joinName, setJoinName] = useState("");
  const [joinLang, setJoinLang] = useState("auto");

  // Sign in state
  const [lookupCode, setLookupCode] = useState(
    lastHousehold?.householdCode || household?.inviteCode || "GHAR26",
  );
  const [lookupHousehold, setLookupHousehold] = useState<Household | null>(household);
  const [lookupMembers, setLookupMembers] = useState<FamilyMember[]>(members);
  const [selectedMemberId, setSelectedMemberId] = useState(members[0]?.id || "");
  const [signinPin, setSigninPin] = useState(["", "", "", ""]);

  const performLookup = async (codeToFetch: string, silent = false) => {
    const clean = codeToFetch.trim().toUpperCase();
    if (clean.length !== 6) {
      if (!silent) toast({ message: "Enter a 6-character household code", variant: "error" });
      return;
    }
    if (inFlightLookupCodeRef.current === clean) {
      return;
    }
    const seq = ++lookupSeqRef.current;
    inFlightLookupCodeRef.current = clean;
    setLoadingLookup(true);
    try {
      const res = await endpoints.lookupMembers(clean);
      if (seq !== lookupSeqRef.current) return;
      setLookupHousehold(res.household);
      setLookupMembers(res.members);
      setSelectedMemberId((prev) =>
        res.members.some((m) => m.id === prev) ? prev : res.members[0]?.id || "",
      );
    } catch (err) {
      if (seq !== lookupSeqRef.current) return;
      setLookupHousehold(null);
      setLookupMembers([]);
      setSelectedMemberId("");
      if (!silent) {
        toast({
          message: err instanceof Error ? err.message : "Household not found",
          variant: "error",
        });
      }
    } finally {
      if (seq === lookupSeqRef.current) {
        inFlightLookupCodeRef.current = null;
        setLoadingLookup(false);
      }
    }
  };

  useEffect(() => {
    if (activeTab === "signin" && lookupCode.length === 6) {
      void performLookup(lookupCode, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const selectedMember = lookupMembers.find((m) => m.id === selectedMemberId) ?? null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    const pinStr = createPin.join("");
    if (!householdName.trim() || !ownerName.trim()) {
      toast({ message: "Please enter both household name and your name", variant: "error" });
      return;
    }
    if (pinStr.length < 4) {
      toast({ message: "Owner account requires a 4-digit PIN", variant: "error" });
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const res = await endpoints.createHousehold({
        householdName: householdName.trim(),
        memberName: ownerName.trim(),
        replyLanguage: createLang,
        pin: pinStr,
      });
      setSession(res.household, res.member, res.members);
      setReplyLanguage(createLang);
      await refreshLedger();
      toast({
        message: `Created ${res.household.name}! Invite code: ${res.household.inviteCode}`,
        variant: "success",
      });
      navigate("/");
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : "Could not create household",
        variant: "error",
      });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    if (inviteCode.trim().length !== 6 || !joinName.trim()) {
      toast({ message: "Enter your 6-character invite code and your name", variant: "error" });
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const res = await endpoints.joinHousehold({
        code: inviteCode.trim().toUpperCase(),
        memberName: joinName.trim(),
        replyLanguage: joinLang,
      });
      const looked = await endpoints.lookupMembers(res.household.inviteCode).catch(() => null);
      setSession(res.household, res.member, looked?.members ?? [res.member]);
      await refreshLedger();
      toast({
        message: `Welcome ${res.member.name}! Joined ${res.household.name}`,
        variant: "success",
      });
      navigate("/");
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : "Could not join household",
        variant: "error",
      });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    if (!lookupHousehold || !selectedMember) {
      toast({ message: "Look up your family code and pick a member first", variant: "error" });
      return;
    }

    const pinStr = signinPin.join("");
    if (selectedMember.hasPin && pinStr.length < 4) {
      toast({ message: `Please enter ${selectedMember.name}'s 4-digit PIN`, variant: "error" });
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const res = await endpoints.login({
        householdId: lookupHousehold.id,
        memberId: selectedMember.id,
        ...(selectedMember.hasPin ? { pin: pinStr } : {}),
      });
      setSession(res.household, res.member, lookupMembers);
      await refreshLedger();
      toast({ message: `Namaste, ${res.member.name}!`, variant: "success" });
      navigate("/");
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : "Sign in failed",
        variant: "error",
      });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center px-4 py-8 max-w-md mx-auto">
      <div className="text-center space-y-2.5 mb-6">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-deep-brown-900 text-amber-400 flex items-center justify-center font-heading text-3xl font-bold shadow-card-lg border-2 border-amber-400/50">
          मु
        </div>
        <h1 className="font-heading text-4xl font-bold text-deep-brown-900 tracking-tight">
          Ghar Ka Munshi
        </h1>
        <p className="text-sm text-deep-brown-600">
          घर का मुंशी • Your family&apos;s voice ledger
        </p>
        <div className="ledger-rule max-w-[200px] mx-auto pt-1" />
      </div>

      <Card variant="ledger" className="p-5 space-y-5">
        <div className="grid grid-cols-3 gap-1.5 bg-cream-200/80 p-1 rounded-xl border border-deep-brown-100">
          {(
            [
              { id: "signin", label: "Sign In" },
              { id: "create", label: "Create" },
              { id: "join", label: "Join" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              disabled={submitting}
              onClick={() => setActiveTab(tab.id)}
              className={`h-10 rounded-lg text-sm font-semibold transition-all disabled:opacity-60 ${
                activeTab === tab.id
                  ? "bg-white text-deep-brown-900 shadow-card-sm"
                  : "text-deep-brown-500 hover:text-deep-brown-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "signin" && (
          <form onSubmit={(e) => void handleSignIn(e)} className="space-y-4">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Family Code"
                  placeholder="GHAR26"
                  value={lookupCode}
                  onChange={(e) => {
                    const next = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
                    setLookupCode(next);
                    if (next !== lookupHousehold?.inviteCode) {
                      setLookupHousehold(null);
                      setLookupMembers([]);
                      setSelectedMemberId("");
                      setSigninPin(["", "", "", ""]);
                    }
                    if (next.length === 6) {
                      void performLookup(next, true);
                    }
                  }}
                  className="font-mono tracking-[0.25em] uppercase font-bold"
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="md"
                loading={loadingLookup}
                disabled={submitting}
                className="min-w-[96px]"
                icon={<Search className="w-4 h-4" />}
                onClick={() => void performLookup(lookupCode)}
              >
                {loadingLookup ? "Loading" : "Load"}
              </Button>
            </div>

            {lookupHousehold && (
              <div className="rounded-xl bg-cream-200/60 border border-deep-brown-100 px-3.5 py-2.5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-deep-brown-500 font-semibold">
                    Family Ledger
                  </p>
                  <p className="font-heading font-bold text-deep-brown-900">
                    {lookupHousehold.name}
                  </p>
                </div>
                <span className="font-mono text-xs font-bold bg-white px-2.5 py-1 rounded-lg border border-deep-brown-200 text-deep-brown-800">
                  {lookupHousehold.inviteCode}
                </span>
              </div>
            )}

            {lookupMembers.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-deep-brown-800">Who is using this phone?</p>
                <div className="grid grid-cols-3 gap-2.5">
                  {lookupMembers.map((m) => {
                    const selected = m.id === selectedMemberId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setSelectedMemberId(m.id);
                          setSigninPin(["", "", "", ""]);
                        }}
                        className={`p-3 rounded-2xl border-2 flex flex-col items-center gap-1.5 transition-all ${
                          selected
                            ? "border-saffron-500 bg-saffron-50/70 shadow-card-sm"
                            : "border-deep-brown-100 bg-white hover:border-deep-brown-200"
                        }`}
                      >
                        <span className="w-10 h-10 rounded-full bg-gradient-saffron text-white font-bold flex items-center justify-center text-base">
                          {m.avatarEmoji || m.name[0]}
                        </span>
                        <span className="text-sm font-semibold text-deep-brown-900 truncate max-w-full">
                          {m.name}
                        </span>
                        <span className="text-[10px] uppercase tracking-wider text-deep-brown-500">
                          {m.role}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedMember?.hasPin && (
              <PinBoxes
                label={
                  lookupHousehold?.inviteCode === "GHAR26"
                    ? "4-Digit PIN (Seeded Amma PIN: 4829)"
                    : "4-Digit Family PIN"
                }
                value={signinPin}
                onChange={setSigninPin}
              />
            )}

            <Button
              type="submit"
              variant="primary"
              size="xl"
              loading={submitting}
              disabled={submitting || loadingLookup || !selectedMember}
              className="w-full"
              icon={<ArrowRight className="w-5 h-5" />}
            >
              {submitting ? "Signing in..." : "Open Family Ledger"}
            </Button>
          </form>
        )}

        {activeTab === "create" && (
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <Input
              label="Household Name"
              placeholder="e.g., Sharma Family"
              icon={<Home className="w-4 h-4" />}
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
              required
            />
            <Input
              label="Your Name"
              placeholder="e.g., Amma"
              icon={<User className="w-4 h-4" />}
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              required
            />
            <div className="space-y-1.5">
              <label
                htmlFor="create-lang"
                className="block text-sm font-medium text-deep-brown-800"
              >
                Preferred Voice Reply Language
              </label>
              <select
                id="create-lang"
                value={createLang}
                onChange={(e) => setCreateLang(e.target.value)}
                className="w-full h-12 rounded-xl border border-deep-brown-200 bg-cream-50 px-3.5 text-deep-brown-900 focus:border-saffron-500 focus:bg-white"
              >
                {SPOKEN_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.nativeLabel})
                  </option>
                ))}
              </select>
            </div>
            <PinBoxes
              label="Set 4-Digit Owner PIN (avoid 1234 / 0000)"
              value={createPin}
              onChange={setCreatePin}
            />
            <Button
              type="submit"
              variant="primary"
              size="xl"
              loading={submitting}
              className="w-full"
              icon={<Sparkles className="w-5 h-5" />}
            >
              {submitting ? "Creating..." : "Create Family Ledger"}
            </Button>
          </form>
        )}

        {activeTab === "join" && (
          <form onSubmit={(e) => void handleJoin(e)} className="space-y-4">
            <Input
              label="6-Character Invite Code"
              placeholder="GHAR26"
              icon={<KeyRound className="w-4 h-4" />}
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase().slice(0, 6))}
              className="font-mono tracking-[0.35em] uppercase text-center font-bold"
              required
            />
            <Input
              label="Your Name"
              placeholder="e.g., Kavitha"
              icon={<Users className="w-4 h-4" />}
              value={joinName}
              onChange={(e) => setJoinName(e.target.value)}
              required
            />
            <div className="space-y-1.5">
              <label
                htmlFor="join-lang"
                className="block text-sm font-medium text-deep-brown-800"
              >
                Preferred Voice Reply Language
              </label>
              <select
                id="join-lang"
                value={joinLang}
                onChange={(e) => setJoinLang(e.target.value)}
                className="w-full h-12 rounded-xl border border-deep-brown-200 bg-cream-50 px-3.5 text-deep-brown-900 focus:border-saffron-500 focus:bg-white"
              >
                {SPOKEN_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.nativeLabel})
                  </option>
                ))}
              </select>
            </div>
            <Button
              type="submit"
              variant="primary"
              size="xl"
              loading={submitting}
              className="w-full"
              icon={<ArrowRight className="w-5 h-5" />}
            >
              {submitting ? "Joining..." : "Join Family Ledger"}
            </Button>
          </form>
        )}
      </Card>

      <p className="text-center text-xs text-deep-brown-500 mt-5 leading-relaxed">
        Understands all 22 Indian languages • Speaks 11 in natural human voices
      </p>
    </div>
  );
}
