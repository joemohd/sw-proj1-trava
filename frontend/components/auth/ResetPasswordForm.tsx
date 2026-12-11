"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, ButtonLink, Heading } from "@/components/ui";
import { ApiError, resetPassword } from "@/lib/api";
import { describeAuthError } from "@/lib/auth/errors";
import { newPasswordError } from "@/lib/auth/validation";
import { ROUTES } from "@/lib/routes";
import { AuthAlert, PasswordField } from "./AuthParts";
import { PasswordResetRequest } from "./PasswordResetRequest";

export interface ResetPasswordFormProps {
  token?: string;
}

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [passwordError, setPasswordError] = useState<string>();
  const [confirmError, setConfirmError] = useState<string>();
  const [errors, setErrors] = useState<string[]>();
  const [state, setState] = useState<"ready" | "submitting" | "invalid" | "reset">("ready");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || state !== "ready") {
      return;
    }
    const nextPasswordErr = newPasswordError(password);
    let nextConfirmErr: string | undefined;
    if (!confirmation) {
      nextConfirmErr = "Confirm your new password.";
    } else if (password !== confirmation) {
      nextConfirmErr = "The new passwords do not match.";
    }
    setPasswordError(nextPasswordErr);
    setConfirmError(nextConfirmErr);
    if (nextPasswordErr) {
      passwordRef.current?.focus();
      return;
    }
    if (nextConfirmErr) {
      confirmRef.current?.focus();
      return;
    }

    setState("submitting");
    setErrors(undefined);
    try {
      await resetPassword(token, password);
      setPassword("");
      setConfirmation("");
      setState("reset");
    } catch (caught) {
      const messages = describeAuthError(caught);
      setErrors(messages);
      if (
        caught instanceof ApiError &&
        caught.status === 400 &&
        messages.some((message) => /link|token/i.test(message))
      ) {
        setState("invalid");
      } else {
        setState("ready");
      }
    }
  }

  let submitStatus: "pending" | "idle" = "idle";
  if (state === "submitting") {
    submitStatus = "pending";
  }

  let content: ReactNode;
  if (state === "reset") {
    content = (
      <div className="auth-status-block">
        <AuthAlert tone="success" messages={["Your password has been reset."]} />
        <ButtonLink href={ROUTES.login} variant="primary" fullWidth>
          Sign in
        </ButtonLink>
      </div>
    );
  } else if (!token || state === "invalid") {
    let noticeMessages = errors;
    if (!noticeMessages && !token) {
      noticeMessages = [
        "This password reset link is missing or incomplete. Request a new link below.",
      ];
    }
    content = (
      <>
        {noticeMessages && <AuthAlert tone="error" messages={noticeMessages} />}
        <PasswordResetRequest />
      </>
    );
  } else {
    content = (
      <form className="auth-form" onSubmit={submit} noValidate>
        {errors && <AuthAlert tone="error" messages={errors} />}
        <PasswordField
          inputRef={passwordRef}
          label="New password"
          autoComplete="new-password"
          value={password}
          error={passwordError}
          onChange={(value) => {
            setPassword(value);
            if (passwordError) {
              setPasswordError(undefined);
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
        <Button
          type="submit"
          fullWidth
          status={submitStatus}
          pendingLabel="Resetting password…"
        >
          Reset password
        </Button>
      </form>
    );
  }

  return (
    <>
      <header className="auth-header">
        <Heading as="h1" scale="h2">
          Reset your password
        </Heading>
      </header>
      {content}
    </>
  );
}
