"use client";

import { useState, type FormEvent } from "react";
import { Button, ButtonLink, Heading } from "@/components/ui";
import { ApiError, resetPassword } from "@/lib/api";
import { describeAuthError } from "@/lib/auth/errors";
import { newPasswordError } from "@/lib/auth/validation";
import { ROUTES } from "@/lib/routes";
import { AuthAlert, PasswordField } from "./AuthParts";
import { PasswordResetRequest } from "./PasswordResetRequest";

export function ResetPasswordForm({ token }: { token?: string }) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errors, setErrors] = useState<string[]>();
  const [state, setState] = useState<"ready" | "submitting" | "invalid" | "reset">("ready");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || state !== "ready") return;
    const invalid = newPasswordError(password) ||
      (password !== confirmation ? "The new passwords do not match." : undefined);
    if (invalid) {
      setErrors([invalid]);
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
      setState(caught instanceof ApiError && caught.status === 400 &&
        messages.some((message) => /link|token/i.test(message)) ? "invalid" : "ready");
    }
  }

  return (
    <>
      <header className="auth-header"><Heading as="h1" scale="h2">Reset your password</Heading></header>
      {state === "reset" ? (
        <div className="auth-status-block">
          <AuthAlert tone="success" messages={["Your password has been reset."]} />
          <ButtonLink href={ROUTES.login} variant="primary" fullWidth>Sign in</ButtonLink>
        </div>
      ) : !token || state === "invalid" ? (
        <>
          {errors && <AuthAlert tone="error" messages={errors} />}
          <PasswordResetRequest />
        </>
      ) : (
        <form className="auth-form" onSubmit={submit} noValidate>
          {errors && <AuthAlert tone="error" messages={errors} />}
          <PasswordField label="New password" autoComplete="new-password" value={password}
            onChange={setPassword} showRules required />
          <PasswordField label="Confirm new password" autoComplete="new-password" value={confirmation}
            onChange={setConfirmation} required />
          <Button type="submit" fullWidth status={state === "submitting" ? "pending" : "idle"}
            pendingLabel="Resetting password…">Reset password</Button>
        </form>
      )}
    </>
  );
}
