"use client";

import { useState, type ReactNode } from "react";
import {
  Button,
  EyeClosedIcon,
  EyeOpenIcon,
  Input,
} from "@/components/ui";

const UPPERCASE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWERCASE_CHARS = "abcdefghijkmnopqrstuvwxyz";
const DIGIT_CHARS = "23456789";
const SYMBOL_CHARS = "!@#$%^&*";
const ALL_PASSWORD_CHARS = `${UPPERCASE_CHARS}${LOWERCASE_CHARS}${DIGIT_CHARS}${SYMBOL_CHARS}`;
const GENERATED_PASSWORD_LENGTH = 12;

function randomIndex(max: number): number {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % max;
  }
  return Math.floor(Math.random() * max);
}

function pickRandomChar(charset: string): string {
  return charset.charAt(randomIndex(charset.length));
}

export function generateTemporaryPassword(): string {
  const chars: string[] = [
    pickRandomChar(UPPERCASE_CHARS),
    pickRandomChar(UPPERCASE_CHARS),
    pickRandomChar(LOWERCASE_CHARS),
    pickRandomChar(LOWERCASE_CHARS),
    pickRandomChar(DIGIT_CHARS),
    pickRandomChar(DIGIT_CHARS),
    pickRandomChar(SYMBOL_CHARS),
    pickRandomChar(SYMBOL_CHARS),
  ];

  while (chars.length < GENERATED_PASSWORD_LENGTH) {
    chars.push(pickRandomChar(ALL_PASSWORD_CHARS));
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join("");
}

export interface TemporaryPasswordFieldProps {
  value: string;
  onChange: (nextValue: string) => void;
  hint: string;
  error?: string;
  disabled?: boolean;
}

export function TemporaryPasswordField({
  value,
  onChange,
  hint,
  error,
  disabled = false,
}: TemporaryPasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  let inputType: "text" | "password" = "password";
  let toggleLabel = "Show password";
  let toggleText = "Show";
  let toggleIcon: ReactNode = <EyeOpenIcon size={15} />;
  if (visible) {
    inputType = "text";
    toggleLabel = "Hide password";
    toggleText = "Hide";
    toggleIcon = <EyeClosedIcon size={15} />;
  }

  return (
    <Input
      label="Temporary password"
      type={inputType}
      required
      hint={hint}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      error={error}
      disableNativeValidation
      afterInput={
        <div className="role-password-actions">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-pressed={visible}
            aria-label={toggleLabel}
            disabled={disabled}
            onClick={() => setVisible((prev) => !prev)}
          >
            {toggleIcon}
            {toggleText}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => {
              onChange(generateTemporaryPassword());
              setVisible(true);
            }}
          >
            Generate
          </Button>
        </div>
      }
    />
  );
}

export interface TemporaryPasswordHandoffProps {
  summary: ReactNode;
  temporaryPassword: string;
  onDone: () => void;
}

export function TemporaryPasswordHandoff({
  summary,
  temporaryPassword,
  onDone,
}: TemporaryPasswordHandoffProps) {
  const [copyFeedback, setCopyFeedback] = useState("");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      setCopyFeedback("Temporary password copied to clipboard.");
    } catch {
      setCopyFeedback("Copy failed. Select and copy the password manually.");
    }
  };

  return (
    <div className="role-form-stack">
      <div className="text-sm leading-relaxed text-text-secondary">
        {summary}
      </div>

      <div className="role-handoff-panel">
        <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
          Temporary password (shown once)
        </span>
        <code className="role-handoff-code">{temporaryPassword}</code>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void handleCopy()}
          >
            Copy temporary password
          </Button>
          <span className="role-handoff-status" aria-live="polite">
            {copyFeedback}
          </span>
        </div>
      </div>

      <div className="role-actions-row pt-2">
        <Button type="button" variant="primary" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}
