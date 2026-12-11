"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { CurrencySelect } from "@/components/itineraries/CurrencySelect";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { Breadcrumbs, Button, Dialog, EmptyState, Heading, Input, SkeletonLine, useToast } from "@/components/ui";
import { changePassword, deactivateMyAccount, getMyProfile, updateMyProfile, type MyProfile } from "@/lib/api";
import { describeAuthError } from "@/lib/auth/errors";
import { setAuthCacheSnapshot } from "@/lib/auth/session-store";
import { compactPhone, FULL_NAME_MAX, newPasswordError } from "@/lib/auth/validation";
import { ROUTES } from "@/lib/routes";
import { AuthAlert, PasswordField } from "./AuthParts";

export function ProfileView() {
  return (
    <AuthenticatedShell mainLabel="Profile and preferences">
      {(user) => <ProfileSettings key={user.id} />}
    </AuthenticatedShell>
  );
}

function ProfileSettings() {
  const [profile, setProfile] = useState<MyProfile>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getMyProfile({ signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setProfile(result);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="app-container py-10">
      <div className="mx-auto flex max-w-2xl flex-col gap-8">
        <Breadcrumbs items={[{ label: "Dashboard", href: ROUTES.dashboard }, { label: "Profile" }]} />
        <Heading as="h1" scale="h2">Profile &amp; preferences</Heading>
        {profile ? (
          <>
            <ProfileDetails profile={profile} onSaved={setProfile} />
            <PasswordSettings />
            {profile.role === "user" && <AccountDeactivation />}
          </>
        ) : failed ? (
          <EmptyState title="Profile unavailable" description="We couldn’t load your account settings."
            action={<Button variant="secondary" onClick={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}>Try again</Button>} />
        ) : <div role="status" aria-label="Loading your settings"><SkeletonLine /></div>}
      </div>
    </div>
  );
}

function ProfileDetails({ profile, onSaved }: { profile: MyProfile; onSaved: (profile: MyProfile) => void }) {
  const { toast } = useToast();
  const [name, setName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phoneNumber ?? "");
  const [currency, setCurrency] = useState(profile.preferredCurrency ?? "");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>();
  const [phoneError, setPhoneError] = useState<string>();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fullName = name.trim();
    const phoneNumber = compactPhone(phone);
    const invalidPhone = phoneNumber && !/^\+[1-9]\d{1,14}$/.test(phoneNumber)
      ? "Enter a phone number with its international calling code." : undefined;
    setPhoneError(invalidPhone);
    if (invalidPhone) return;
    setErrors(undefined);
    setBusy(true);
    try {
      const saved = await updateMyProfile({
        fullName,
        ...(phoneNumber ? { phoneNumber } : {}),
        ...(currency ? { preferredCurrency: currency } : {}),
      });
      const { id, fullName: savedName, emailAddress, username, role, isVerified } = saved;
      setAuthCacheSnapshot({ id, fullName: savedName, emailAddress, username, role, isVerified });
      setName(savedName);
      setPhone(saved.phoneNumber ?? "");
      setCurrency(saved.preferredCurrency ?? "");
      onSaved(saved);
      toast("Profile saved.");
    } catch (caught) {
      setErrors(describeAuthError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="flex min-w-0 flex-col gap-4" onSubmit={save}>
      <Heading as="h2" scale="h3">Personal details</Heading>
      {errors && <AuthAlert tone="error" messages={errors} />}
      <Input label="Full name" autoComplete="name" value={name} maxLength={FULL_NAME_MAX}
        onChange={(event) => setName(event.target.value)} required />
      <Input label="Phone number" type="tel" autoComplete="tel" value={phone} error={phoneError}
        onChange={(event) => setPhone(event.target.value)} required={Boolean(profile.phoneNumber)} />
      <CurrencySelect label="Budget currency" value={currency} onChange={setCurrency} />
      <div><Button type="submit" status={busy ? "pending" : "idle"} pendingLabel="Saving…">Save profile</Button></div>
    </form>
  );
}

function PasswordSettings() {
  const { toast } = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const invalid = newPasswordError(next) ||
      (next !== confirmation ? "The new passwords do not match." : undefined);
    if (invalid) {
      setErrors([invalid]);
      return;
    }
    setErrors(undefined);
    setBusy(true);
    try {
      await changePassword(current, next);
      setCurrent("");
      setNext("");
      setConfirmation("");
      toast("Password changed.");
    } catch (caught) {
      setErrors(describeAuthError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="flex min-w-0 flex-col gap-4" onSubmit={save}>
      <Heading as="h2" scale="h3">Password</Heading>
      {errors && <AuthAlert tone="error" messages={errors} />}
      <PasswordField label="Current password" autoComplete="current-password" value={current} onChange={setCurrent} required />
      <PasswordField label="New password" autoComplete="new-password" value={next} onChange={setNext} showRules required />
      <PasswordField label="Confirm new password" autoComplete="new-password" value={confirmation} onChange={setConfirmation} required />
      <div><Button type="submit" variant="secondary" status={busy ? "pending" : "idle"}
        pendingLabel="Changing password…">Change password</Button></div>
    </form>
  );
}

function AccountDeactivation() {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>();

  async function deactivate() {
    if (busy) return;
    setBusy(true);
    setErrors(undefined);
    try {
      await deactivateMyAccount();
      setAuthCacheSnapshot(null);
      toast("Your account was deactivated.");
      router.replace(ROUTES.login);
    } catch (caught) {
      setErrors(describeAuthError(caught));
      setBusy(false);
    }
  }

  return (
    <section className="flex min-w-0 flex-col gap-4" aria-labelledby="deactivate-heading">
      <Heading id="deactivate-heading" as="h2" scale="h3">Deactivate account</Heading>
      <div><Button variant="secondary" onClick={() => { setErrors(undefined); setOpen(true); }}>Deactivate account</Button></div>
      <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next); }} dismissDisabled={busy}
        label="Deactivate account" title="Deactivate your Trava account?"
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Keep account</Button>
            <Button variant="destructive" status={busy ? "pending" : "idle"} pendingLabel="Deactivating…"
              onClick={() => void deactivate()}>Deactivate account</Button>
          </>
        }>
        <p>You’ll be signed out and your public posts and itineraries will be hidden. You can’t deactivate while you have an upcoming or ongoing confirmed booking.</p>
        {errors && <AuthAlert tone="error" messages={errors} />}
      </Dialog>
    </section>
  );
}
