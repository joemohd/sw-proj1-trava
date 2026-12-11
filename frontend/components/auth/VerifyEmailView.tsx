"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, verifyEmail } from "@/lib/api";
import { safeRedirectPath } from "@/lib/auth/validation";
import { describeAuthError } from "@/lib/auth/errors";
import {
  ButtonLink,
  CardLabel,
  Heading,
  LinkButton,
  Prose,
  Spinner,
} from "@/components/ui";
import { authHref, ROUTES } from "@/lib/routes";
import { AuthAlert, ResendVerificationForm } from "./AuthParts";

interface VerifyingState {
  status: "verifying";
}

interface VerifiedState {
  status: "verified";
}

interface VerificationFailedState {
  status: "failed";
  message: string;
}

type VerifyState = VerifyingState | VerifiedState | VerificationFailedState;

const INVALID_LINK = "This verification link is invalid or has expired.";

export function VerifyEmailView() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const next = safeRedirectPath(searchParams.get("next"), "");

  let initialState: VerifyState;
  if (token) {
    initialState = { status: "verifying" };
  } else {
    initialState = {
      status: "failed",
      message: "This verification link is incomplete.",
    };
  }

  const [state, setState] = useState<VerifyState>(initialState);

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;

    verifyEmail(token)
      .then(() => {
        if (active) {
          setState({ status: "verified" });
        }
      })
      .catch((error: unknown) => {
        let message = INVALID_LINK;
        if (error instanceof ApiError && error.status !== 400) {
          message = describeAuthError(error)[0];
        }
        if (active) {
          setState({ status: "failed", message });
        }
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
        <ButtonLink href={authHref(ROUTES.login, next)} variant="primary" fullWidth>
          {next ? "Continue to your selection" : "Sign in"}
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
      <ResendVerificationForm next={next} />
      <LinkButton href={authHref(ROUTES.login, next)} className="px-0">
        Back to sign in
      </LinkButton>
    </div>
  );
}
