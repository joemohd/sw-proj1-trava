"use client";

import {
  useId,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type Ref,
} from "react";
import { FormField } from "@/components/ui";
import { POST_MAX_TAGS, TAG_MAX_LENGTH } from "@/lib/api/journal";
import { cn } from "@/lib/cn";

export interface TagInputProps {
  inputRef?: Ref<HTMLInputElement>;
  tags: string[];
  onChange: (nextTags: string[]) => void;
  disabled?: boolean;
}

/**
 * Accessible chip input for post tags (BLG-08, GEN-02).
 * Normalises tags to trimmed lowercase, enforces max length, deduplicates
 * case-insensitively, and caps at POST_MAX_TAGS.
 */
export function TagInput({
  inputRef,
  tags,
  onChange,
  disabled = false,
}: TagInputProps) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;

  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  const atCap = tags.length >= POST_MAX_TAGS;
  const isInputDisabled = disabled || atCap;

  const tryAddTags = (rawValue: string): boolean => {
    const pieces = rawValue.split(",");
    const nextTags = [...tags];
    let firstError: string | undefined;

    for (const piece of pieces) {
      const normalized = piece.trim().toLowerCase();
      if (!normalized) continue;

      if (normalized.length > TAG_MAX_LENGTH) {
        firstError ??= `Tags can be at most ${TAG_MAX_LENGTH} characters.`;
        continue;
      }

      if (nextTags.some((existing) => existing.toLowerCase() === normalized)) {
        firstError ??= `“${normalized}” is already added.`;
        continue;
      }

      if (nextTags.length >= POST_MAX_TAGS) {
        firstError ??= `You can add up to ${POST_MAX_TAGS} tags.`;
        break;
      }

      nextTags.push(normalized);
    }

    if (nextTags.length !== tags.length) {
      onChange(nextTags);
    }

    setError(firstError);
    return !firstError;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      if (!draft.trim()) {
        setDraft("");
        setError(undefined);
        return;
      }
      const ok = tryAddTags(draft);
      if (ok) {
        setDraft("");
      }
      return;
    }

    if (event.key === "Backspace" && draft === "" && tags.length > 0 && !disabled) {
      event.preventDefault();
      onChange(tags.slice(0, -1));
      setError(undefined);
    }
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    if (error) setError(undefined);

    if (value.includes(",")) {
      const parts = value.split(",");
      const remainder = parts.pop() ?? "";
      const toCommit = parts.join(",");
      const ok = tryAddTags(toCommit);
      setDraft(ok ? remainder : value.replace(/,+$/, ""));
      return;
    }

    setDraft(value);
  };

  const handleBlur = () => {
    if (!draft.trim()) {
      setDraft("");
      return;
    }
    const ok = tryAddTags(draft);
    if (ok) {
      setDraft("");
    }
  };

  const handleRemove = (tagToRemove: string) => {
    if (disabled) return;
    onChange(tags.filter((t) => t !== tagToRemove));
    setError(undefined);
  };

  const hint = atCap
    ? `Maximum of ${POST_MAX_TAGS} tags reached. Remove a tag to add another.`
    : `Press Enter or comma to add. Up to ${POST_MAX_TAGS} tags, ${TAG_MAX_LENGTH} characters each.`;

  return (
    <FormField
      label="Tags"
      htmlFor={inputId}
      hint={hint}
      hintId={hintId}
      error={error}
      errorId={errorId}
      counter={{ current: tags.length, max: POST_MAX_TAGS }}
    >
      <div
        className={cn(
          "je-tag-box",
          Boolean(error) && "is-invalid",
          isInputDisabled && "is-disabled",
        )}
      >
        {tags.map((tag) => (
          <span key={tag} className="je-tag-chip">
            <span className="je-tag-chip-text">{tag}</span>
            <button
              type="button"
              className="je-tag-remove"
              disabled={disabled}
              aria-label={`Remove tag ${tag}`}
              onClick={() => handleRemove(tag)}
            >
              ✕
            </button>
          </span>
        ))}

        <input
          ref={inputRef}
          id={inputId}
          type="text"
          className="je-tag-input"
          value={draft}
          disabled={isInputDisabled}
          placeholder={atCap ? "Tag limit reached" : "Add a tag"}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={cn(hintId, error ? errorId : undefined) || undefined}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
        />
      </div>
    </FormField>
  );
}
