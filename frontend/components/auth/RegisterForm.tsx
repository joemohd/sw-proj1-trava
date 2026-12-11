"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { getCountries, getCurrentUser, register, type CountryOption } from "@/lib/api";
import { describeRegisterError } from "@/lib/auth/errors";
import {
  toRegisterPayload,
  safeRedirectPath,
  validateRegister,
  type FieldErrors,
  type RegisterField,
} from "@/lib/auth/validation";
import {
  Button,
  ButtonLink,
  CardLabel,
  Dialog,
  Heading,
  Input,
  Prose,
  Select,
} from "@/components/ui";
import { authHref, ROUTES } from "@/lib/routes";
import {
  AuthAlert,
  focusFirstError,
  PasswordField,
  ResendVerificationForm,
} from "./AuthParts";

export function RegisterForm() {
  const router = useRouter();
  const next = safeRedirectPath(useSearchParams().get("next"), "");
  const [fullName, setFullName] = useState("");
  const [emailAddress, setEmailAddress] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [countryOfOriginId, setCountryOfOriginId] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [countriesLoading, setCountriesLoading] = useState(true);
  const [countriesError, setCountriesError] = useState<string | null>(null);
  const [countriesAttempt, setCountriesAttempt] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<RegisterField>>({});
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [legalDialog, setLegalDialog] = useState<"terms" | "privacy" | null>(null);

  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const countryRef = useRef<HTMLSelectElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((user) => {
        if (active && user) {
          let target: string = ROUTES.dashboard;
          if (next) {
            target = next;
          }
          router.replace(target);
        }
      })
      .catch(() => {
      });
    return () => {
      active = false;
    };
  }, [router, next]);

  const retryLoadCountries = () => {
    setCountriesLoading(true);
    setCountriesError(null);
    setCountriesAttempt((prev) => prev + 1);
  };

  useEffect(() => {
    let active = true;
    getCountries()
      .then((list) => {
        if (active) {
          setCountries(list);
        }
      })
      .catch(() => {
        if (active) {
          setCountriesError("Unable to load countries right now.");
        }
      })
      .finally(() => {
        if (active) {
          setCountriesLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [countriesAttempt]);

  const clearFieldError = (field: RegisterField) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const validateSingleField = (field: RegisterField) => {
    const errors = validateRegister({
      fullName,
      emailAddress,
      username,
      password,
      countryOfOriginId,
      phoneNumber,
      acceptedTerms,
    });
    setFieldErrors((prev) => ({ ...prev, [field]: errors[field] }));
  };

  const focusFirstRegisterError = (errors: FieldErrors<RegisterField>) => {
    focusFirstError(errors, [
      ["fullName", fullNameRef.current],
      ["emailAddress", emailRef.current],
      ["username", usernameRef.current],
      ["password", passwordRef.current],
      ["countryOfOriginId", countryRef.current],
      ["phoneNumber", phoneRef.current],
      ["acceptedTerms", termsRef.current],
    ]);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const draft = {
      fullName,
      emailAddress,
      username,
      password,
      countryOfOriginId,
      phoneNumber,
      acceptedTerms,
    };

    const errors = validateRegister(draft);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      focusFirstRegisterError(errors);
      return;
    }

    setSubmitting(true);
    setFormErrors([]);

    try {
      const payload = toRegisterPayload(draft);
      const { user } = await register({ ...payload, ...(next ? { next } : {}) });
      setRegisteredEmail(user.emailAddress);
    } catch (caught) {
      const failure = describeRegisterError(caught);
      setFieldErrors((prev) => ({ ...prev, ...failure.fieldErrors }));
      setFormErrors(failure.messages);
      if (Object.keys(failure.fieldErrors).length > 0) {
        focusFirstRegisterError(failure.fieldErrors);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (registeredEmail) {
    return (
      <div className="auth-status-block">
        <CardLabel>Account created</CardLabel>
        <Heading as="h1" scale="h2">
          Check your email
        </Heading>
        <Prose className="text-text-secondary">
          We sent a verification link to <strong>{registeredEmail}</strong>.
          Verify your address to unlock flight and hotel bookings.
        </Prose>

        <ButtonLink href={authHref(ROUTES.login, next, true)} variant="primary" fullWidth>
          Continue to sign in
        </ButtonLink>

        <ResendVerificationForm emailAddress={registeredEmail} next={next} />
      </div>
    );
  }

  let countriesRetryStatus: "pending" | "idle" = "idle";
  let countryPlaceholder = "Select a country";
  if (countriesError) {
    countryPlaceholder = "Unable to load countries";
  }
  if (countriesLoading) {
    countriesRetryStatus = "pending";
    countryPlaceholder = "Loading countries…";
  }

  let submitStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitStatus = "pending";
  }

  let legalTitle = "Terms of Service";
  let legalContent: ReactNode = (
    <div className="flex flex-col gap-3">
      <p className="m-0">
        By creating a Trava account, you agree to provide accurate
        traveller information and follow airline and hotel cancellation
        policies displayed before checkout.
      </p>
      <p className="m-0">
        Flight and hotel inventory holds expire after ten minutes if
        checkout is not completed. Community posts and reviews must remain
        respectful and authentic.
      </p>
    </div>
  );
  if (legalDialog === "privacy") {
    legalTitle = "Privacy Policy";
    legalContent = (
      <div className="flex flex-col gap-3">
        <p className="m-0">
          Trava collects only the account, booking, and itinerary details
          needed to deliver travel planning and reservation services.
        </p>
        <p className="m-0">
          Payment details are processed securely through Stripe and raw card
          numbers are never stored by Trava. Private itineraries and
          bookings remain accessible only to your account.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="auth-header">
        <Heading as="h1" scale="h2">
          Create account
        </Heading>
      </header>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formErrors.length > 0 && (
          <AuthAlert tone="error" messages={formErrors} />
        )}
        {countriesError && (
          <div className="flex flex-col gap-2">
            <AuthAlert tone="warning" messages={[countriesError]} />
            <div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                status={countriesRetryStatus}
                pendingLabel="Retrying…"
                onClick={retryLoadCountries}
              >
                Retry loading countries
              </Button>
            </div>
          </div>
        )}

        <Input
          ref={fullNameRef}
          label="Full name"
          type="text"
          autoComplete="name"
          placeholder="Nadia Haddad"
          disableNativeValidation
          value={fullName}
          error={fieldErrors.fullName}
          required
          onBlur={() => {
            if (fullName.trim()) {
              validateSingleField("fullName");
            }
          }}
          onChange={(e) => {
            setFullName(e.target.value);
            clearFieldError("fullName");
          }}
        />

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
          onBlur={() => {
            if (emailAddress.trim()) {
              validateSingleField("emailAddress");
            }
          }}
          onChange={(e) => {
            setEmailAddress(e.target.value);
            clearFieldError("emailAddress");
          }}
        />

        <Input
          ref={usernameRef}
          label="Username"
          type="text"
          autoComplete="username"
          placeholder="nadia.haddad"
          hint="3–30 characters: letters, numbers, dots, or underscores."
          disableNativeValidation
          value={username}
          error={fieldErrors.username}
          required
          onBlur={() => {
            if (username.trim()) {
              validateSingleField("username");
            }
          }}
          onChange={(e) => {
            setUsername(e.target.value);
            clearFieldError("username");
          }}
        />

        <PasswordField
          inputRef={passwordRef}
          label="Password"
          value={password}
          error={fieldErrors.password}
          autoComplete="new-password"
          showRules
          required
          onBlur={() => {
            if (password) {
              validateSingleField("password");
            }
          }}
          onChange={(val) => {
            setPassword(val);
            clearFieldError("password");
          }}
        />

        <Select
          ref={countryRef}
          label="Country of origin"
          placeholder={countryPlaceholder}
          value={countryOfOriginId}
          error={fieldErrors.countryOfOriginId}
          disabled={countries.length === 0}
          options={countries.map((c) => ({ value: c.id, label: c.name }))}
          required
          onBlur={() => {
            if (countryOfOriginId) {
              validateSingleField("countryOfOriginId");
            }
          }}
          onChange={(e) => {
            setCountryOfOriginId(e.target.value);
            clearFieldError("countryOfOriginId");
          }}
        />

        <Input
          ref={phoneRef}
          label="Phone number (optional)"
          type="tel"
          autoComplete="tel"
          placeholder="+20 12 3456 7890"
          hint="Include your country code, e.g. +20 12 3456 7890."
          disableNativeValidation
          normalize="phone"
          onNormalized={(normalized) => setPhoneNumber(normalized)}
          value={phoneNumber}
          error={fieldErrors.phoneNumber}
          onBlur={() => {
            if (phoneNumber.trim()) {
              validateSingleField("phoneNumber");
            }
          }}
          onChange={(e) => {
            setPhoneNumber(e.target.value);
            clearFieldError("phoneNumber");
          }}
        />

        <div className="field">
          <div className="auth-terms-row">
            <input
              ref={termsRef}
              id="register-accepted-terms"
              type="checkbox"
              className="choice-check"
              checked={acceptedTerms}
              aria-invalid={Boolean(fieldErrors.acceptedTerms) || undefined}
              aria-describedby={fieldErrors.acceptedTerms && "register-accepted-terms-error"}
              onChange={(e) => {
                setAcceptedTerms(e.target.checked);
                clearFieldError("acceptedTerms");
              }}
            />
            <span className="auth-terms-copy">
              <label htmlFor="register-accepted-terms" className="cursor-pointer">
                I agree to Trava&apos;s
              </label>{" "}
              <button
                type="button"
                className="auth-inline-link"
                onClick={() => setLegalDialog("terms")}
              >
                Terms of Service
              </button>{" "}
              and{" "}
              <button
                type="button"
                className="auth-inline-link"
                onClick={() => setLegalDialog("privacy")}
              >
                Privacy Policy
              </button>
              .
            </span>
          </div>
          {fieldErrors.acceptedTerms && (
            <p
              id="register-accepted-terms-error"
              className="field-error is-visible"
              role="alert"
            >
              <span className="error-icon" aria-hidden="true">!</span>
              <span>{fieldErrors.acceptedTerms}</span>
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="primary"
          fullWidth
          status={submitStatus}
          pendingLabel="Creating account…"
        >
          Create account
        </Button>
      </form>

      <Dialog
        open={legalDialog !== null}
        onOpenChange={(open) => {
          if (!open) {
            setLegalDialog(null);
          }
        }}
        label="Legal"
        title={legalTitle}
        footer={
          <Button variant="primary" onClick={() => setLegalDialog(null)}>
            Close
          </Button>
        }
      >
        {legalContent}
      </Dialog>
    </>
  );
}
