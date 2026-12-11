"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CurrencySelect } from "@/components/itineraries/CurrencySelect";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Breadcrumbs,
  Button,
  Dialog,
  EmptyState,
  Heading,
  Input,
  SkeletonBlock,
  SkeletonLine,
  useToast,
} from "@/components/ui";
import {
  changePassword,
  deactivateMyAccount,
  getMyProfile,
  updateMyProfile,
  type MyProfile,
} from "@/lib/api";
import { describeAuthError } from "@/lib/auth/errors";
import { setAuthCacheSnapshot } from "@/lib/auth/session-store";
import {
  compactPhone,
  FULL_NAME_MAX,
  newPasswordError,
} from "@/lib/auth/validation";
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
    getMyProfile({ signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setProfile(result);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailed(true);
        }
      });
    return () => controller.abort();
  }, [attempt]);

  let content: ReactNode;
  if (profile) {
    content = (
      <>
        <ProfileDetails profile={profile} onSaved={setProfile} />
        <PasswordSettings />
        {profile.role === "user" && <AccountDeactivation />}
      </>
    );
  } else if (failed) {
    content = (
      <EmptyState
        title="Profile unavailable"
        description="We couldn’t load your account settings."
        action={
          <Button
            variant="secondary"
            onClick={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            Try again
          </Button>
        }
      />
    );
  } else {
    content = (
      <div
        role="status"
        aria-label="Loading your settings"
        className="flex flex-col gap-6"
      >
        <SkeletonLine variant="short" />
        <SkeletonBlock className="skeleton-block-md" />
        <SkeletonBlock className="skeleton-block-md" />
      </div>
    );
  }

  return (
    <div className="app-container py-10">
      <div className="mx-auto flex max-w-2xl flex-col gap-8">
        <Breadcrumbs
          items={[
            { label: "Dashboard", href: ROUTES.dashboard },
            { label: "Profile" },
          ]}
        />
        <Heading as="h1" scale="h2">
          Profile &amp; preferences
        </Heading>
        {content}
      </div>
    </div>
  );
}

interface ProfileUpdateInput {
  fullName: string;
  phoneNumber?: string;
  preferredCurrency?: string;
}

interface ProfileDetailsProps {
  profile: MyProfile;
  onSaved: (profile: MyProfile) => void;
}

function ProfileDetails({ profile, onSaved }: ProfileDetailsProps) {
  const { toast } = useToast();
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phoneNumber ?? "");
  const [currency, setCurrency] = useState(profile.preferredCurrency ?? "");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>();
  const [nameError, setNameError] = useState<string>();
  const [phoneError, setPhoneError] = useState<string>();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const fullName = name.trim();
    let nextNameError: string | undefined;
    if (!fullName) {
      nextNameError = "Full name is required.";
    }
    const phoneNumber = compactPhone(phone);
    let nextPhoneError: string | undefined;
    if (phoneNumber && !/^\+[1-9]\d{1,14}$/.test(phoneNumber)) {
      nextPhoneError =
        "Enter a phone number with its international calling code (e.g. +20 12 3456 7890).";
    }
    setNameError(nextNameError);
    setPhoneError(nextPhoneError);
    if (nextNameError) {
      nameRef.current?.focus();
      return;
    }
    if (nextPhoneError) {
      phoneRef.current?.focus();
      return;
    }

    setErrors(undefined);
    setBusy(true);
    try {
      const payload: ProfileUpdateInput = { fullName };
      if (phoneNumber) {
        payload.phoneNumber = phoneNumber;
      }
      if (currency) {
        payload.preferredCurrency = currency;
      }
      const saved = await updateMyProfile(payload);
      const {
        id,
        fullName: savedName,
        emailAddress,
        username,
        role,
        isVerified,
      } = saved;
      setAuthCacheSnapshot({
        id,
        fullName: savedName,
        emailAddress,
        username,
        role,
        isVerified,
      });
      setName(savedName);
      setPhone(saved.phoneNumber ?? "");
      setCurrency(saved.preferredCurrency ?? "");
      onSaved(saved);
      toast("Profile saved");
    } catch (caught) {
      setErrors(describeAuthError(caught));
    } finally {
      setBusy(false);
    }
  }

  let saveStatus: "pending" | "idle" = "idle";
  if (busy) {
    saveStatus = "pending";
  }

  return (
    <form
      className="flex min-w-0 flex-col gap-4 border-t border-border-subtle pt-6"
      onSubmit={save}
      noValidate
    >
      <Heading as="h2" scale="h3">
        Personal details
      </Heading>
      {errors && <AuthAlert tone="error" messages={errors} />}
      <Input
        ref={nameRef}
        label="Full name"
        autoComplete="name"
        value={name}
        maxLength={FULL_NAME_MAX}
        error={nameError}
        disableNativeValidation
        onChange={(event) => {
          setName(event.target.value);
          if (nameError) {
            setNameError(undefined);
          }
        }}
        required
      />
      <Input
        ref={phoneRef}
        label="Phone number"
        type="tel"
        autoComplete="tel"
        placeholder="+20 12 3456 7890"
        hint="Optional. Include your country code, e.g. +20 12 3456 7890."
        normalize="phone"
        onNormalized={(normalized) => setPhone(normalized)}
        value={phone}
        error={phoneError}
        disableNativeValidation
        onChange={(event) => {
          setPhone(event.target.value);
          if (phoneError) {
            setPhoneError(undefined);
          }
        }}
      />
      <CurrencySelect
        label="Budget currency"
        value={currency}
        onChange={setCurrency}
      />
      <div>
        <Button type="submit" status={saveStatus} pendingLabel="Saving…">
          Save profile
        </Button>
      </div>
    </form>
  );
}

function PasswordSettings() {
  const { toast } = useToast();
  const currentRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>();
  const [currentError, setCurrentError] = useState<string>();
  const [nextError, setNextError] = useState<string>();
  const [confirmError, setConfirmError] = useState<string>();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    let nextCurrentError: string | undefined;
    if (!current) {
      nextCurrentError = "Enter your current password.";
    }
    const nextPasswordErr = newPasswordError(next);
    let nextConfirmError: string | undefined;
    if (!confirmation) {
      nextConfirmError = "Confirm your new password.";
    } else if (next !== confirmation) {
      nextConfirmError = "The new passwords do not match.";
    }

    setCurrentError(nextCurrentError);
    setNextError(nextPasswordErr);
    setConfirmError(nextConfirmError);

    if (nextCurrentError) {
      currentRef.current?.focus();
      return;
    }
    if (nextPasswordErr) {
      nextRef.current?.focus();
      return;
    }
    if (nextConfirmError) {
      confirmRef.current?.focus();
      return;
    }

    setErrors(undefined);
    setBusy(true);
    try {
      await changePassword(current, next);
      setCurrent("");
      setNext("");
      setConfirmation("");
      toast("Password changed");
    } catch (caught) {
      setErrors(describeAuthError(caught));
    } finally {
      setBusy(false);
    }
  }

  let saveStatus: "pending" | "idle" = "idle";
  if (busy) {
    saveStatus = "pending";
  }

  return (
    <form
      className="flex min-w-0 flex-col gap-4 border-t border-border-subtle pt-6"
      onSubmit={save}
      noValidate
    >
      <Heading as="h2" scale="h3">
        Password
      </Heading>
      {errors && <AuthAlert tone="error" messages={errors} />}
      <PasswordField
        inputRef={currentRef}
        label="Current password"
        autoComplete="current-password"
        value={current}
        error={currentError}
        onChange={(value) => {
          setCurrent(value);
          if (currentError) {
            setCurrentError(undefined);
          }
        }}
        required
      />
      <PasswordField
        inputRef={nextRef}
        label="New password"
        autoComplete="new-password"
        value={next}
        error={nextError}
        onChange={(value) => {
          setNext(value);
          if (nextError) {
            setNextError(undefined);
          }
        }}
        showRules
        required
      />
      <PasswordField
        inputRef={confirmRef}
        label="Confirm new password"
        autoComplete="new-password"
        value={confirmation}
        error={confirmError}
        onChange={(value) => {
          setConfirmation(value);
          if (confirmError) {
            setConfirmError(undefined);
          }
        }}
        required
      />
      <div>
        <Button
          type="submit"
          variant="secondary"
          status={saveStatus}
          pendingLabel="Changing password…"
        >
          Change password
        </Button>
      </div>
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
    if (busy) {
      return;
    }
    setBusy(true);
    setErrors(undefined);
    try {
      await deactivateMyAccount();
      setAuthCacheSnapshot(null);
      toast("Your account was deactivated");
      router.replace(ROUTES.login);
    } catch (caught) {
      setErrors(describeAuthError(caught));
      setBusy(false);
    }
  }

  let deactivateStatus: "pending" | "idle" = "idle";
  if (busy) {
    deactivateStatus = "pending";
  }

  return (
    <section
      className="flex min-w-0 flex-col gap-4 border-t border-border-default pt-6"
      aria-labelledby="deactivate-heading"
    >
      <Heading id="deactivate-heading" as="h2" scale="h3">
        Deactivate account
      </Heading>
      <p className="m-0 text-sm text-text-secondary">
        Deactivating signs you out and hides your public posts and itineraries.
        Your comments and reviews remain attributed to &ldquo;Deleted user&rdquo;.
        Deactivation is unavailable while you have upcoming confirmed bookings.
      </p>
      <div>
        <Button
          variant="secondary"
          onClick={() => {
            setErrors(undefined);
            setOpen(true);
          }}
        >
          Deactivate account
        </Button>
      </div>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!busy) {
            setOpen(nextOpen);
          }
        }}
        dismissDisabled={busy}
        label="Deactivate account"
        title="Deactivate your Trava account?"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Keep account
            </Button>
            <Button
              variant="destructive"
              status={deactivateStatus}
              pendingLabel="Deactivating…"
              onClick={() => void deactivate()}
            >
              Deactivate account
            </Button>
          </>
        }
      >
        <p>
          You’ll be signed out and your public posts and itineraries will be
          hidden. You can’t deactivate while you have an upcoming or ongoing
          confirmed booking.
        </p>
        {errors && <AuthAlert tone="error" messages={errors} />}
      </Dialog>
    </section>
  );
}
