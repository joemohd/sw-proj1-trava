"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type FormEvent, type Ref } from "react";
import eyeClosedIcon from "@/public/login/eye-closed.svg";
import eyeOpenIcon from "@/public/login/eye-open.svg";
import { resendVerification } from "@/lib/api";
import { describeAuthError, type AlertTone } from "@/lib/auth/errors";
import {
  passwordRules,
  validateEmail,
  type FieldErrors,
} from "@/lib/auth/validation";
import {
  Button,
  Input,
  LinkButton,
  SkeletonBlock,
  SkeletonLine,
  Wordmark,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { ROUTES } from "@/lib/routes";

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

export function AuthAlert({ tone, messages }: { tone: AlertTone; messages: string[]; }) {
  if (messages.length === 0) {
    return null;
  } else {
    return (
      <div
        role={tone === "error" || tone === "warning" ? "alert" : "status"}
        className={cn("auth-alert", `auth-alert-${tone}`)}
      >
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

export function PasswordChecklist({ password }: { password: string }) {
  const rules = passwordRules(password);

  return (
    <ul className="auth-rules" aria-label="Password requirements">
      {rules.map((rule) => (
        <li key={rule.label} className={cn(rule.ok && "is-met")}>
          <span className="auth-rule-mark" aria-hidden="true">
            {rule.ok ? "✓" : "·"}
          </span>
          <span>{rule.label}</span>
        </li>
      ))}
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

  return (
    <Input
      ref={inputRef}
      label={label}
      type={visible ? "text" : "password"}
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
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => setVisible((prev) => !prev)}
        >
          <span
            className={cn("auth-password-icon-stack", visible && "is-visible")}
            aria-hidden="true"
          >
            <Image
              src={eyeOpenIcon}
              alt=""
              width={18}
              height={18}
              className="auth-password-icon is-open"
            />
            <Image
              src={eyeClosedIcon}
              alt=""
              width={18}
              height={18}
              className="auth-password-icon is-closed"
            />
          </span>
        </button>
      }
      afterInput={showRules ? <PasswordChecklist password={value} /> : undefined}
    />
  );
}

export function ResendVerificationForm({ emailAddress }: { emailAddress?: string; }) {
  const [typedEmail, setTypedEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [notice, setNotice] = useState<{ tone: AlertTone; messages: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    } else {
      const timer = window.setInterval(() => {
        setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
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
      }

      setBusy(true);
      setNotice(null);

      try {
        const { message } = await resendVerification(target);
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
  };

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
            if (emailError) setEmailError(undefined);
          }}
        />
      )}

      {notice && <AuthAlert tone={notice.tone} messages={notice.messages} />}

      <Button
        type="submit"
        variant="secondary"
        fullWidth
        disabled={cooldown > 0}
        status={busy ? "pending" : "idle"}
        pendingLabel="Sending…"
      >
        {cooldown > 0 ? `Resend available in ${cooldown}s` : "Resend verification email"}
      </Button>
    </form>
  );
}

export function AuthTopbar() {
  const pathname = usePathname();
  const isLogin = pathname === ROUTES.login;
  const isRegister = pathname === ROUTES.register;

  return (
    <header className="auth-topbar">
      <div className="app-container auth-topbar-inner">
        <Link href={ROUTES.home} className="no-underline" aria-label="Trava home">
          <Wordmark showMark markSize={24} />
        </Link>

        {(isLogin || isRegister) && (
          <nav aria-label="Account navigation">
            {isLogin && (
              <LinkButton href={ROUTES.register} className="px-0">Create account</LinkButton>
            )}
            {isRegister && (
              <LinkButton href={ROUTES.login} className="px-0">Sign in</LinkButton>
            )}
          </nav>
        )}
      </div>
    </header>
  );
}

export function AuthCardSkeleton() {
  return (
    <div className="flex flex-col gap-5" role="status" aria-label="Loading form">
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
