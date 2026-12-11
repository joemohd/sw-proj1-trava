"use client";

import {
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type Ref,
} from "react";
import { FormField } from "@/components/ui";
import { POST_MAX_TAGS, TAG_MAX_LENGTH } from "@/lib/api";
import { cn } from "@/lib/cn";

export interface TagInputProps {
  inputRef?: Ref<HTMLInputElement>;
  tags: string[];
  onChange: (nextTags: string[]) => void;
  disabled?: boolean;
}

export function TagInput({
  inputRef,
  tags,
  onChange,
  disabled = false,
}: TagInputProps) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const localInputRef = useRef<HTMLInputElement | null>(null);

  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  const atCap = tags.length >= POST_MAX_TAGS;

  useImperativeHandle<HTMLInputElement | null, HTMLInputElement | null>(
    inputRef,
    () => localInputRef.current,
    [],
  );

  const tryAddTags = (rawValue: string): boolean => {
    const pieces = rawValue.split(",");
    const nextTags = [...tags];
    let firstError: string | undefined;

    for (const piece of pieces) {
      const normalized = piece.trim().toLowerCase();
      if (!normalized) {
        continue;
      }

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
    if (atCap && value.length >= draft.length) {
      return;
    }
    if (error) {
      setError(undefined);
    }

    if (value.includes(",")) {
      const parts = value.split(",");
      const remainder = parts.pop() ?? "";
      const toCommit = parts.join(",");
      const ok = tryAddTags(toCommit);
      if (ok) {
        setDraft(remainder);
      } else {
        setDraft(value.replace(/,+$/, ""));
      }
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
    if (disabled) {
      return;
    }
    onChange(tags.filter((t) => t !== tagToRemove));
    setError(undefined);
    localInputRef.current?.focus();
  };

  let hint: string;
  if (atCap) {
    hint = `Maximum of ${POST_MAX_TAGS} tags reached. Press Backspace or remove a tag to add another.`;
  } else {
    hint = `Press Enter or comma to add. Up to ${POST_MAX_TAGS} tags, ${TAG_MAX_LENGTH} characters each.`;
  }

  let inputPlaceholder: string;
  if (atCap) {
    inputPlaceholder = "Tag limit reached";
  } else {
    inputPlaceholder = "Add a tag";
  }

  let ariaInvalid: "true" | undefined;
  let describedByErrorId: string | undefined;
  if (error) {
    ariaInvalid = "true";
    describedByErrorId = errorId;
  }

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
          disabled && "is-disabled",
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
          ref={localInputRef}
          id={inputId}
          type="text"
          className="je-tag-input"
          value={draft}
          disabled={disabled}
          placeholder={inputPlaceholder}
          aria-invalid={ariaInvalid}
          aria-describedby={cn(hintId, describedByErrorId) || undefined}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
        />
      </div>
    </FormField>
  );
}
