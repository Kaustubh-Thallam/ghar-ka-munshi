import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Globe, Home, KeyRound, Search, Sparkles, User, Users } from "lucide-react";
import { endpoints } from "@/api/endpoints";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toast";
import { getLastHouseholdPointer, useAuthStore } from "@/hooks/stores/authStore";
import { useLedgerStore } from "@/hooks/stores/ledgerStore";
import { usePrefsStore } from "@/hooks/stores/prefsStore";
import { useT } from "@/lib/i18n";
import { SPOKEN_LANGUAGES, type FamilyMember, type Household } from "@/types/domain";

type TabMode = "create" | "join" | "signin";

const ROLE_LABEL_KEYS = {
  owner: "roleOwner",
  admin: "roleAdmin",
  member: "roleMember",
  viewer: "roleViewer",
} as const;

function PinBoxes({
  value,
  onChange,
  label,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  label: string;
}) {
  const { t } = useT();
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

  const handlePaste = (idx: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const digits = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!digits) return;
    e.preventDefault();
    const next = [...value];
    for (let offset = 0; offset < digits.length && idx + offset < 4; offset++) {
      next[idx + offset] = digits[offset];
    }
    onChange(next);
    refs.current[Math.min(3, idx + digits.length)]?.focus();
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !value[idx] && idx > 0) {
      refs.current[idx - 1]?.focus();
    } else if (e.key === "ArrowLeft" && idx > 0) {
      refs.current[idx - 1]?.focus();
    } else if (e.key === "ArrowRight" && idx < 3) {
      refs.current[idx + 1]?.focus();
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
            onPaste={(e) => handlePaste(idx, e)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            aria-label={t("pinDigitLabel", { n: idx + 1 })}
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
  const { setReplyLanguage, setUiLanguage } = usePrefsStore();
  const { t, lang: activeLang } = useT();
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
  const [joinPreview, setJoinPreview] = useState<{
    householdName: string;
    inviteCode: string;
  } | null>(null);

  useEffect(() => {
    const clean = inviteCode.trim().toUpperCase();
    if (clean.length !== 6) {
      setJoinPreview(null);
      return;
    }
    let cancelled = false;
    void endpoints
      .previewInvite(clean)
      .then((res) => {
        if (!cancelled) setJoinPreview(res);
      })
      .catch(() => {
        if (!cancelled) setJoinPreview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [inviteCode]);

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
      if (!silent) toast({ message: t("errInvalidCode"), variant: "error" });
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

  const handleHeaderLanguageChange = (langCode: string) => {
    setReplyLanguage(langCode);
    setUiLanguage(langCode);
    setCreateLang(langCode);
    setJoinLang(langCode);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    const pinStr = createPin.join("");
    if (!householdName.trim() || !ownerName.trim()) {
      toast({ message: t("errEnterHouseholdName"), variant: "error" });
      return;
    }
    if (pinStr.length < 4) {
      toast({ message: t("errOwnerPinRequired"), variant: "error" });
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
      if (createLang !== "auto") {
        setUiLanguage(createLang);
      }
      await refreshLedger();
      toast({
        message: t("welcomeToastCreated", {
          name: res.household.name,
          code: res.household.inviteCode,
        }),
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
      toast({ message: t("errJoinFields"), variant: "error" });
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
      setReplyLanguage(joinLang);
      if (joinLang !== "auto") {
        setUiLanguage(joinLang);
      }
      await refreshLedger();
      toast({
        message: t("welcomeToastJoined", {
          name: res.member.name,
          household: res.household.name,
        }),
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
      toast({ message: t("errPickMemberFirst"), variant: "error" });
      return;
    }

    const pinStr = signinPin.join("");
    if (selectedMember.hasPin && pinStr.length < 4) {
      toast({
        message: t("errEnterMemberPin", { name: selectedMember.name }),
        variant: "error",
      });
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
      toast({ message: t("welcomeToastNamaste", { name: res.member.name }), variant: "success" });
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
    <div className="min-h-screen flex flex-col justify-center px-4 py-6 max-w-md mx-auto">
      <div className="flex justify-end mb-3">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-cream-200/80 border border-deep-brown-200 px-3 py-1 text-xs font-medium text-deep-brown-800">
          <Globe className="w-3.5 h-3.5 text-saffron-600 shrink-0" />
          <label htmlFor="welcome-ui-lang" className="sr-only">
            {t("languageLabel")}
          </label>
          <select
            id="welcome-ui-lang"
            aria-label={t("languageLabel")}
            value={activeLang}
            onChange={(e) => handleHeaderLanguageChange(e.target.value)}
            className="bg-transparent text-xs font-semibold text-deep-brown-900 focus:outline-none cursor-pointer"
          >
            {SPOKEN_LANGUAGES.filter((l) => l.code !== "auto").map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeLabel} ({lang.name})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="text-center space-y-2.5 mb-6">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-deep-brown-900 text-amber-400 flex items-center justify-center font-heading text-3xl font-bold shadow-card-lg border-2 border-amber-400/50">
          मु
        </div>
        <h1 className="font-heading text-4xl font-bold text-deep-brown-900 tracking-tight">
          {t("appName")}
        </h1>
        <p className="text-sm text-deep-brown-600">{t("appSubtitle")}</p>
        <div className="ledger-rule max-w-[200px] mx-auto pt-1" />
      </div>

      <Card variant="ledger" className="p-5 space-y-5">
        <div className="grid grid-cols-3 gap-1.5 bg-cream-200/80 p-1 rounded-xl border border-deep-brown-100">
          {(
            [
              { id: "signin", label: t("signIn") },
              { id: "create", label: t("create") },
              { id: "join", label: t("join") },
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
                  label={t("familyCode")}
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
                {loadingLookup ? t("loading") : t("load")}
              </Button>
            </div>

            {lookupHousehold && (
              <div className="rounded-xl bg-cream-200/60 border border-deep-brown-100 px-3.5 py-2.5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-deep-brown-500 font-semibold">
                    {t("familyLedger")}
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
                <p className="text-sm font-medium text-deep-brown-800">{t("whoUsingPhone")}</p>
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
                          {t(ROLE_LABEL_KEYS[m.role])}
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
                    ? t("pinSeededLabel")
                    : t("pinFamilyLabel")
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
              {submitting ? t("signingIn") : t("openFamilyLedger")}
            </Button>
          </form>
        )}

        {activeTab === "create" && (
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <Input
              label={t("householdName")}
              placeholder={t("householdPlaceholder")}
              icon={<Home className="w-4 h-4" />}
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
              required
            />
            <Input
              label={t("yourName")}
              placeholder={t("yourNameOwnerPlaceholder")}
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
                {t("preferredLanguage")}
              </label>
              <select
                id="create-lang"
                value={createLang}
                onChange={(e) => {
                  const val = e.target.value;
                  setCreateLang(val);
                  if (val !== "auto") {
                    setUiLanguage(val);
                  }
                }}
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
              label={t("setOwnerPin")}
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
              {submitting ? t("creating") : t("createFamilyLedger")}
            </Button>
          </form>
        )}

        {activeTab === "join" && (
          <form onSubmit={(e) => void handleJoin(e)} className="space-y-4">
            <Input
              label={t("inviteCodeLabel")}
              placeholder="GHAR26"
              icon={<KeyRound className="w-4 h-4" />}
              value={inviteCode}
              onChange={(e) =>
                setInviteCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))
              }
              className="font-mono tracking-[0.35em] uppercase text-center font-bold"
              required
            />
            {joinPreview && (
              <div className="rounded-xl bg-saffron-50/80 border border-saffron-200 px-3.5 py-2 text-xs font-semibold text-deep-brown-900">
                {t("joiningHouseholdBanner", { name: joinPreview.householdName })}
              </div>
            )}
            <Input
              label={t("yourName")}
              placeholder={t("yourNameJoinPlaceholder")}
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
                {t("preferredLanguage")}
              </label>
              <select
                id="join-lang"
                value={joinLang}
                onChange={(e) => {
                  const val = e.target.value;
                  setJoinLang(val);
                  if (val !== "auto") {
                    setUiLanguage(val);
                  }
                }}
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
              {submitting ? t("joining") : t("joinFamilyLedger")}
            </Button>
          </form>
        )}
      </Card>

      <p className="text-center text-xs text-deep-brown-500 mt-5 leading-relaxed">
        {t("welcomeFooter")}
      </p>
    </div>
  );
}
