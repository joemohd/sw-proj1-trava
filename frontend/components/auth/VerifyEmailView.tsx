"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, verifyEmail } from "@/lib/api";
import { describeAuthError } from "@/lib/auth/errors";
import {
  ButtonLink,
  CardLabel,
  Heading,
  LinkButton,
  Prose,
  Spinner,
} from "@/components/ui";
import { ROUTES } from "@/lib/routes";
import { AuthAlert, ResendVerificationForm } from "./AuthParts";

type VerifyState =
  | { status: "verifying" }
  | { status: "verified" }
  | { status: "failed"; message: string };

const INVALID_LINK = "This verification link is invalid or has expired.";

export function VerifyEmailView() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [state, setState] = useState<VerifyState>(
    token
      ? { status: "verifying" }
      : {
          status: "failed",
          message: "This verification link is incomplete.",
        },
  );

  useEffect(() => {
    if (!token) return;
    let active = true;

    verifyEmail(token)
      .then(() => {
        if (active) setState({ status: "verified" });
      })
      .catch((error: unknown) => {
        const message =
          error instanceof ApiError && error.status !== 400
            ? describeAuthError(error)[0]
            : INVALID_LINK;
        if (active) setState({ status: "failed", message });
      });

    return () => {
      active = false;
    };
  }, [token]);

  if (state.status === "verifying") {
    return (
      <div className="auth-status-block" role="status" aria-live="polite">
        <CardLabel>Email verification</CardLabel>
        <div className="flex items-center gap-3">
          <Spinner className="text-accent" />
          <Heading as="h1" scale="h2">
            Verifying your email…
          </Heading>
        </div>
        <Prose className="text-text-secondary">
          This only takes a moment.
        </Prose>
      </div>
    );
  }

  if (state.status === "verified") {
    return (
      <div className="auth-status-block">
        <CardLabel>Email verified</CardLabel>
        <Heading as="h1" scale="h2">
          Your address is confirmed
        </Heading>
        <Prose className="text-text-secondary">
          You can now book flights and independent hotels with your Trava
          account.
        </Prose>
        <ButtonLink href={ROUTES.login} variant="primary" fullWidth>
          Sign in
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="auth-status-block">
      <CardLabel>Email verification</CardLabel>
      <Heading as="h1" scale="h2">
        This link did not work
      </Heading>
      <AuthAlert
        tone="error"
        messages={[
          `${state.message} Verification links last 24 hours. Enter your email to request a new one.`,
        ]}
      />
      <ResendVerificationForm />
      <LinkButton href={ROUTES.login} className="px-0">
        Back to sign in
      </LinkButton>
    </div>
  );
}
