"use client";

import { useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import { requestPasswordReset } from "@/lib/api";
import { describeAuthError } from "@/lib/auth/errors";
import { validateEmail } from "@/lib/auth/validation";
import { AuthAlert } from "./AuthParts";

export function PasswordResetRequest({ initialEmail = "" }: { initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [fieldError, setFieldError] = useState<string>();
  const [error, setError] = useState<string[]>();
  const [state, setState] = useState<"ready" | "submitting" | "sent">("ready");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state !== "ready") return;
    const invalid = validateEmail(email);
    setFieldError(invalid);
    if (invalid) return;
    setError(undefined);
    setState("submitting");
    try {
      await requestPasswordReset(email);
      setState("sent");
    } catch (caught) {
      setError(describeAuthError(caught));
      setState("ready");
    }
  }

  if (state === "sent") {
    return <AuthAlert tone="info" messages={[
      "If an eligible account matches that address, we’ll send a reset link. Check your inbox and spam folder.",
    ]} />;
  }

  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      {error && <AuthAlert tone="error" messages={error} />}
      <Input label="Email address" type="email" autoComplete="email" value={email}
        onChange={(event) => setEmail(event.target.value)} error={fieldError} required />
      <Button type="submit" fullWidth status={state === "submitting" ? "pending" : "idle"}
        pendingLabel="Requesting link…">
        Send reset link
      </Button>
    </form>
  );
}
