"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { getCurrentUser, login } from "@/lib/api";
import { describeLoginError, type AlertTone } from "@/lib/auth/errors";
import {
  safeRedirectPath,
  validateLogin,
  type FieldErrors,
  type LoginField,
} from "@/lib/auth/validation";
import {
  Button,
  Dialog,
  Heading,
  Input,
  LinkButton,
  useToast,
} from "@/components/ui";
import { ROUTES } from "@/lib/routes";
import { AuthAlert, focusFirstError, PasswordField } from "./AuthParts";

interface LoginBanner {
  tone: AlertTone;
  messages: string[];
}

interface LoginDraft {
  emailAddress: string;
  password: string;
  newPassword?: string;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const nextPath = safeRedirectPath(searchParams.get("next"), ROUTES.dashboard);
  const justRegistered = searchParams.get("registered") === "1";

  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [needsNewPassword, setNeedsNewPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<LoginField>>({});
  let initialBanner: LoginBanner | null = null;
  if (justRegistered) {
    initialBanner = {
      tone: "success",
      messages: ["Account created. Sign in with your email and password."],
    };
  }
  const [banner, setBanner] = useState<LoginBanner | null>(initialBanner);
  const [submitting, setSubmitting] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const newPasswordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((user) => {
        if (active && user) {
          router.replace(nextPath);
        }
      })
      .catch(() => {
      });
    return () => {
      active = false;
    };
  }, [nextPath, router]);

  const clearFieldError = (field: LoginField) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const validateSingleField = (field: LoginField) => {
    const draft: LoginDraft = {
      emailAddress: emailAddress.trim(),
      password,
    };
    if (needsNewPassword) {
      draft.newPassword = newPassword;
    }
    const errors = validateLogin(draft, needsNewPassword);
    setFieldErrors((prev) => ({ ...prev, [field]: errors[field] }));
  };

  const focusFirstLoginError = (errors: FieldErrors<LoginField>) => {
    focusFirstError(errors, [
      ["emailAddress", emailRef.current],
      ["password", passwordRef.current],
      ["newPassword", newPasswordRef.current],
    ]);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload: LoginDraft = {
      emailAddress: emailAddress.trim(),
      password,
    };
    if (needsNewPassword) {
      payload.newPassword = newPassword;
    }

    const errors = validateLogin(payload, needsNewPassword);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      focusFirstLoginError(errors);
      return;
    }

    setSubmitting(true);
    setBanner(null);

    try {
      const { user } = await login(payload);
      toast(`Welcome back, ${user.fullName.split(" ")[0]}.`);
      router.replace(nextPath);
      router.refresh();
    } catch (caught) {
      const failure = describeLoginError(caught);
      if (failure.mustChangePassword) {
        setNeedsNewPassword(true);
      }
      setBanner({ tone: failure.tone, messages: failure.messages });
    } finally {
      setSubmitting(false);
    }
  };

  let passwordLabel = "Password";
  let submitLabel = "Sign in";
  if (needsNewPassword) {
    passwordLabel = "Temporary password";
    submitLabel = "Save new password & sign in";
  }

  let submitStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitStatus = "pending";
  }

  return (
    <>
      <header className="auth-header">
        <Heading as="h1" scale="h2">
          Sign in
        </Heading>
      </header>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {banner && <AuthAlert tone={banner.tone} messages={banner.messages} />}

        <Input
          ref={emailRef}
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          disableNativeValidation
          value={emailAddress}
          error={fieldErrors.emailAddress}
          required
          onBlur={() => validateSingleField("emailAddress")}
          onChange={(e) => {
            setEmailAddress(e.target.value);
            clearFieldError("emailAddress");
          }}
        />

        <PasswordField
          inputRef={passwordRef}
          label={passwordLabel}
          value={password}
          error={fieldErrors.password}
          autoComplete="current-password"
          required
          onBlur={() => validateSingleField("password")}
          onChange={(val) => {
            setPassword(val);
            clearFieldError("password");
          }}
        />

        {needsNewPassword && (
          <PasswordField
            inputRef={newPasswordRef}
            label="New password"
            value={newPassword}
            error={fieldErrors.newPassword}
            autoComplete="new-password"
            showRules
            required
            onBlur={() => validateSingleField("newPassword")}
            onChange={(val) => {
              setNewPassword(val);
              clearFieldError("newPassword");
            }}
          />
        )}

        <div className="flex justify-end -mt-2">
          <LinkButton
            type="button"
            className="px-0"
            onClick={() => setRecoveryOpen(true)}
          >
            Forgot password?
          </LinkButton>
        </div>

        <Button
          type="submit"
          variant="primary"
          fullWidth
          status={submitStatus}
          pendingLabel="Signing in…"
        >
          {submitLabel}
        </Button>
      </form>

      <Dialog
        open={recoveryOpen}
        onOpenChange={setRecoveryOpen}
        label="Account recovery"
        title="Resetting your password"
        footer={
          <Button variant="primary" onClick={() => setRecoveryOpen(false)}>
            Got it
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="m-0">
            Password reset emails are not available here yet. If you cannot
            access your account, contact a Trava administrator for a temporary
            password.
          </p>
          <p className="m-0">
            Once you receive a temporary password, return here and sign in with
            it — you will be asked to choose a new password right away.
          </p>
        </div>
      </Dialog>
    </>
  );
}
