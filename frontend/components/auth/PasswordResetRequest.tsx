"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import { requestPasswordReset } from "@/lib/api";
import { describeAuthError } from "@/lib/auth/errors";
import { validateEmail } from "@/lib/auth/validation";
import { AuthAlert } from "./AuthParts";

export interface PasswordResetRequestProps {
  initialEmail?: string;
}

export function PasswordResetRequest({ initialEmail = "" }: PasswordResetRequestProps) {
  const emailRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState(initialEmail);
  const [fieldError, setFieldError] = useState<string>();
  const [error, setError] = useState<string[]>();
  const [state, setState] = useState<"ready" | "submitting" | "sent">("ready");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state !== "ready") {
      return;
    }
    const invalid = validateEmail(email);
    setFieldError(invalid);
    if (invalid) {
      emailRef.current?.focus();
      return;
    }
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
    return (
      <AuthAlert
        tone="info"
        messages={[
          "If an eligible account matches that address, we’ll send a reset link. Check your inbox and spam folder.",
        ]}
      />
    );
  }

  let submitStatus: "pending" | "idle" = "idle";
  if (state === "submitting") {
    submitStatus = "pending";
  }

  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      {error && <AuthAlert tone="error" messages={error} />}
      <Input
        ref={emailRef}
        label="Email address"
        type="email"
        autoComplete="email"
        disableNativeValidation
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
          if (fieldError) {
            setFieldError(undefined);
          }
        }}
        error={fieldError}
        required
      />
      <Button
        type="submit"
        fullWidth
        status={submitStatus}
        pendingLabel="Requesting link…"
      >
        Send reset link
      </Button>
    </form>
  );
}
