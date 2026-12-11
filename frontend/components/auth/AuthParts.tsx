"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode, type Ref } from "react";
import { resendVerification } from "@/lib/api";
import { describeAuthError, type AlertTone } from "@/lib/auth/errors";
import {
  passwordRules,
  safeRedirectPath,
  validateEmail,
  type FieldErrors,
} from "@/lib/auth/validation";
import {
  Button,
  EyeClosedIcon,
  EyeOpenIcon,
  Input,
  LinkButton,
  Navbar,
  SkeletonBlock,
  SkeletonLine,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { authHref, ROUTES } from "@/lib/routes";

export function focusFirstError<K extends string>(
  errors: FieldErrors<K>,
  order: ReadonlyArray<readonly [K, HTMLElement | null]>,
) {
  for (const [field, el] of order) {
    if (errors[field] && el) {
      el.focus();
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      break;
    }
  }
}

const ALERT_SYMBOL: Record<AlertTone, string> = {
  error: "!",
  warning: "!",
  info: "i",
  success: "✓",
};

export interface AuthAlertProps {
  tone: AlertTone;
  messages: string[];
}

export function AuthAlert({ tone, messages }: AuthAlertProps) {
  if (messages.length === 0) {
    return null;
  } else {
    let alertRole: "alert" | "status" = "status";
    if (tone === "error" || tone === "warning") {
      alertRole = "alert";
    }

    return (
      <div role={alertRole} className={cn("auth-alert", `auth-alert-${tone}`)}>
        <span className="auth-alert-icon" aria-hidden="true">{ALERT_SYMBOL[tone]}</span>

        <ul className="auth-alert-list">
          {messages.map((msg) => (
            <li key={msg}>{msg}</li>
          ))}
        </ul>
      </div>
    );
  }
}

interface PasswordChecklistProps {
  password: string;
}

function PasswordChecklist({ password }: PasswordChecklistProps) {
  const rules = passwordRules(password);

  return (
    <ul className="auth-rules" aria-label="Password requirements">
      {rules.map((rule) => {
        let ruleMark = "·";
        if (rule.ok) {
          ruleMark = "✓";
        }
        return (
          <li key={rule.label} className={cn(rule.ok && "is-met")}>
            <span className="auth-rule-mark" aria-hidden="true">
              {ruleMark}
            </span>

            <span>{rule.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

export interface PasswordFieldProps {
  inputRef?: Ref<HTMLInputElement>;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  hint?: string;
  autoComplete?: string;
  placeholder?: string;
  showRules?: boolean;
  required?: boolean;
}

export function PasswordField({
  inputRef,
  label,
  value,
  onChange,
  onBlur,
  error,
  hint,
  autoComplete,
  placeholder,
  showRules = false,
  required
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  let inputType = "password";
  let toggleLabel = "Show password";
  if (visible) {
    inputType = "text";
    toggleLabel = "Hide password";
  }

  let afterInput: ReactNode;
  if (showRules) {
    afterInput = <PasswordChecklist password={value} />;
  }

  return (
    <Input
      ref={inputRef}
      label={label}
      type={inputType}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      autoComplete={autoComplete}
      placeholder={placeholder}
      required={required}
      hint={hint}
      error={error}
      disableNativeValidation
      inputWrapperClassName="auth-password-wrap"
      endAdornment={
        <button
          type="button"
          className="auth-password-toggle"
          aria-label={toggleLabel}
          aria-pressed={visible}
          onClick={() => setVisible((prev) => !prev)}
        >
          <span
            className={cn("auth-password-icon-stack", visible && "is-visible")}
            aria-hidden="true"
          >
            <EyeOpenIcon
              size={18}
              className="auth-password-icon is-open"
            />
            <EyeClosedIcon
              size={18}
              className="auth-password-icon is-closed"
            />
          </span>
        </button>
      }
      afterInput={afterInput}
    />
  );
}

export interface ResendVerificationFormProps {
  emailAddress?: string;
  next?: string;
}

export function ResendVerificationForm({ emailAddress, next }: ResendVerificationFormProps) {
  const [typedEmail, setTypedEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [notice, setNotice] = useState<AuthAlertProps | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    } else {
      const timer = window.setInterval(() => {
        setCooldown((prev) => {
          if (prev <= 1) {
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      return () => window.clearInterval(timer);
    }
  }, [cooldown]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (cooldown > 0) {
      return;
    } else {
      const target = emailAddress ?? typedEmail;
      const err = validateEmail(target);

      setEmailError(err);

      if (err) {
        return;
      } else {
        setBusy(true);
        setNotice(null);

        try {
          const { message } = await resendVerification(target, undefined, next);
          setCooldown(DESIGN_TOKENS.RESEND_COOLDOWN_SECONDS);
          setNotice({
            tone: "info",
            messages: [
              message,
              "It can take a minute or two. Check your spam folder if it does not arrive.",
            ],
          });
        } catch (caught) {
          setNotice({
            tone: "error",
            messages: describeAuthError(caught),
          });
        } finally {
          setBusy(false);
        }
      }
    }
  };

  let buttonStatus: "pending" | "idle" = "idle";
  if (busy) {
    buttonStatus = "pending";
  }

  let buttonLabel = "Resend verification email";
  if (cooldown > 0) {
    buttonLabel = `Resend available in ${cooldown}s`;
  }

  return (
    <form className="auth-form w-full" onSubmit={handleSubmit} noValidate>
      {emailAddress === undefined && (
        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          disableNativeValidation
          value={typedEmail}
          error={emailError}
          onBlur={() => {
            if (typedEmail.trim()) {
              setEmailError(validateEmail(typedEmail));
            }
          }}
          onChange={(e) => {
            setTypedEmail(e.target.value);
            if (emailError) {
              setEmailError(undefined);
            }
          }}
        />
      )}

      {notice && <AuthAlert tone={notice.tone} messages={notice.messages} />}

      <Button
        type="submit"
        variant="secondary"
        fullWidth
        disabled={cooldown > 0}
        status={buttonStatus}
        pendingLabel="Sending…"
      >
        {buttonLabel}
      </Button>
    </form>
  );
}

export function AuthTopbar() {
  const pathname = usePathname();
  const next = safeRedirectPath(useSearchParams().get("next"), "");
  const isLogin = pathname === ROUTES.login;
  const isRegister = pathname === ROUTES.register;

  return (
    <Navbar
      links={[]}
      actions={
        isLogin ? (
          <LinkButton href={authHref(ROUTES.register, next)} className="px-0">
            Create account
          </LinkButton>
        ) : isRegister ? (
          <LinkButton href={authHref(ROUTES.login, next)} className="px-0">
            Sign in
          </LinkButton>
        ) : undefined
      }
    />
  );
}

export function AuthCardSkeleton() {
  return (
    <div className="flex flex-col gap-5" role="status" aria-busy="true" aria-label="Loading form">
      <div className="flex flex-col gap-2">
        <SkeletonLine variant="short" />
        <SkeletonLine variant="title" />
        <SkeletonLine />
      </div>
      
      <div className="flex flex-col gap-4">
        <SkeletonBlock className="h-11 w-full" />
        <SkeletonBlock className="h-11 w-full" />
        <SkeletonBlock className="h-11 w-full" />
      </div>
    </div>
  );
}
