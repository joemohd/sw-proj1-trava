"use client";

import {
  useId,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/cn";
import { normalizePhoneNumber } from "@/lib/phone";

export { normalizePhoneNumber };

export interface FieldErrorProps {
  id?: string;
  message?: string;
}

/**
 * Canonical non-colour `!` inline field error signifier.
 */
export function FieldError({ id, message }: FieldErrorProps) {
  if (!message) return null;
  return (
    <div id={id} className="field-error is-visible" role="alert">
      <span className="error-icon" aria-hidden="true">
        !
      </span>
      <span>{message}</span>
    </div>
  );
}

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  /** Live-region status on the label row (e.g. "Normalized"). */
  status?: string;
  /** Optional right-aligned counter text on the label row (e.g. "42 / 160"). */
  counter?: { current: number; max: number };
  hintId?: string;
  errorId?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Composable form field wrapper enforcing Gestalt proximity (6px label-to-input gap),
 * accessible hints, live status, character counters, and non-colour `!` error signifiers.
 */
export function FormField({
  label,
  htmlFor,
  hint,
  error,
  status,
  counter,
  hintId,
  errorId,
  className,
  children,
}: FormFieldProps) {
  const hasHeaderMeta = Boolean(status || counter);
  const isNearLimit = counter ? counter.current >= counter.max * 0.85 : false;

  return (
    <div className={cn("field", className)}>
      {hasHeaderMeta ? (
        <div className="field-label-row">
          <label className="field-label" htmlFor={htmlFor}>
            {label}
          </label>
          {status && (
            <span className="field-status" aria-live="polite">
              {status}
            </span>
          )}
          {counter && (
            <span
              className={cn(
                "char-counter tabular-val",
                isNearLimit && "is-near-limit",
              )}
              aria-live="polite"
            >
              {counter.current} / {counter.max}
            </span>
          )}
        </div>
      ) : (
        <label className="field-label" htmlFor={htmlFor}>
          {label}
        </label>
      )}

      {hint && (
        <span id={hintId} className="field-hint">
          {hint}
        </span>
      )}

      {children}

      <FieldError id={errorId} message={error} />
    </div>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  ref?: Ref<HTMLInputElement>;
  label?: string;
  hint?: string;
  /** External validation error message (takes precedence over native blur validation). */
  error?: string;
  /** Custom error message shown when native HTML5 constraint validation fails on blur. */
  validationMessage?: string;
  /** Disable native HTML5 blur validation when a form manages its own validation messages. */
  disableNativeValidation?: boolean;
  /** Optional Postel normalization applied on blur. */
  normalize?: "phone" | ((value: string) => string);
  /** Callback invoked with the normalized value on blur (required to keep controlled inputs in sync). */
  onNormalized?: (value: string) => void;
  /** Explicit visual state override (e.g. for server-verified validity). */
  invalid?: boolean;
  valid?: boolean;
  /** Optional inline adornment rendered inside a wrapper next to the `<input>` (e.g. password toggle). */
  endAdornment?: ReactNode;
  /** Optional class applied to the wrapper created when `endAdornment` is provided. */
  inputWrapperClassName?: string;
  /** Optional supplemental content rendered below the input inside `FormField` (e.g. password checklist). */
  afterInput?: ReactNode;
  fieldClassName?: string;
}

/**
 * Editorial text input with blur-only validation (clears immediately on correction),
 * optional Postel normalization, and automatic FormField accessibility wiring.
 */
export function Input({
  ref,
  id: providedId,
  label,
  hint,
  error: externalError,
  validationMessage,
  disableNativeValidation = false,
  normalize,
  onNormalized,
  invalid: externalInvalid,
  valid,
  endAdornment,
  inputWrapperClassName,
  afterInput,
  fieldClassName,
  className,
  onBlur,
  onChange,
  "aria-describedby": ariaDescribedBy,
  ...props
}: InputProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = `${id}-error`;

  const [touchedInvalid, setTouchedInvalid] = useState(false);
  const [nativeMsg, setNativeMsg] = useState<string | undefined>(undefined);
  const [statusMsg, setStatusMsg] = useState<string | undefined>(undefined);

  const activeError =
    externalError ??
    (!disableNativeValidation && touchedInvalid
      ? (validationMessage ?? nativeMsg)
      : undefined);
  const isInvalid = externalInvalid ?? Boolean(activeError);

  const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
    const el = event.currentTarget;

    if (normalize) {
      const raw = el.value;
      const normalized =
        normalize === "phone" ? normalizePhoneNumber(raw) : normalize(raw);
      if (normalized !== raw) {
        if (onNormalized) {
          onNormalized(normalized);
          setStatusMsg("Formatted");
        } else if (props.value === undefined) {
          el.value = normalized;
          setStatusMsg("Formatted");
        }
      } else if (!raw.trim()) {
        setStatusMsg(undefined);
      }
    }

    if (!disableNativeValidation) {
      if (!el.validity.valid) {
        setTouchedInvalid(true);
        setNativeMsg(el.validationMessage);
      } else {
        setTouchedInvalid(false);
        setNativeMsg(undefined);
      }
    }

    onBlur?.(event);
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const el = event.currentTarget;
    if (!disableNativeValidation && touchedInvalid && el.validity.valid) {
      setTouchedInvalid(false);
      setNativeMsg(undefined);
    }
    if (statusMsg) setStatusMsg(undefined);
    onChange?.(event);
  };

  const describedBy = cn(
    ariaDescribedBy,
    hintId,
    activeError ? errorId : undefined,
  ) || undefined;

  const inputEl = (
    <input
      ref={ref}
      id={id}
      aria-invalid={isInvalid ? "true" : undefined}
      aria-describedby={describedBy}
      onBlur={handleBlur}
      onChange={handleChange}
      className={cn(
        "input",
        isInvalid && "is-invalid",
        valid && !isInvalid && "is-valid",
        className,
      )}
      {...props}
    />
  );

  const controlEl = endAdornment ? (
    <div className={inputWrapperClassName}>
      {inputEl}
      {endAdornment}
    </div>
  ) : (
    inputEl
  );

  if (!label) return controlEl;

  return (
    <FormField
      label={label}
      htmlFor={id}
      hint={hint}
      hintId={hintId}
      error={activeError}
      errorId={errorId}
      status={statusMsg}
      className={fieldClassName}
    >
      {controlEl}
      {afterInput}
    </FormField>
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  showCounter?: boolean;
  invalid?: boolean;
  fieldClassName?: string;
}

/**
 * Editorial textarea with optional live character counter (`is-near-limit` at 85%).
 */
export function Textarea({
  id: providedId,
  label,
  hint,
  error,
  showCounter = false,
  invalid: externalInvalid,
  maxLength,
  value,
  defaultValue,
  onChange,
  fieldClassName,
  className,
  "aria-describedby": ariaDescribedBy,
  ...props
}: TextareaProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = `${id}-error`;

  const [uncontrolledLength, setUncontrolledLength] = useState(
    typeof defaultValue === "string" ? defaultValue.length : 0,
  );
  const currentLength =
    typeof value === "string" ? value.length : uncontrolledLength;

  const isInvalid = externalInvalid ?? Boolean(error);
  const describedBy = cn(
    ariaDescribedBy,
    hintId,
    error ? errorId : undefined,
  ) || undefined;

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    if (value === undefined) {
      setUncontrolledLength(event.currentTarget.value.length);
    }
    onChange?.(event);
  };

  const textareaEl = (
    <textarea
      id={id}
      maxLength={maxLength}
      value={value}
      defaultValue={defaultValue}
      aria-invalid={isInvalid ? "true" : undefined}
      aria-describedby={describedBy}
      onChange={handleChange}
      className={cn("input textarea", isInvalid && "is-invalid", className)}
      {...props}
    />
  );

  if (!label) return textareaEl;

  return (
    <FormField
      label={label}
      htmlFor={id}
      hint={hint}
      hintId={hintId}
      error={error}
      errorId={errorId}
      counter={
        showCounter && maxLength
          ? { current: currentLength, max: maxLength }
          : undefined
      }
      className={fieldClassName}
    >
      {textareaEl}
    </FormField>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  ref?: Ref<HTMLSelectElement>;
  label?: string;
  hint?: string;
  error?: string;
  options?: SelectOption[];
  placeholder?: string;
  invalid?: boolean;
  fieldClassName?: string;
}

/**
 * Native `<select>` reserved for 7+ predictable, alphabetical choices (e.g. countries, currencies).
 * Use `SegmentedControl` for 2–4 short choices.
 */
export function Select({
  ref,
  id: providedId,
  label,
  hint,
  error,
  options,
  placeholder,
  invalid: externalInvalid,
  fieldClassName,
  className,
  children,
  "aria-describedby": ariaDescribedBy,
  ...props
}: SelectProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = `${id}-error`;
  const isInvalid = externalInvalid ?? Boolean(error);
  const describedBy = cn(
    ariaDescribedBy,
    hintId,
    error ? errorId : undefined,
  ) || undefined;

  const selectEl = (
    <select
      ref={ref}
      id={id}
      aria-invalid={isInvalid ? "true" : undefined}
      aria-describedby={describedBy}
      className={cn("input select", isInvalid && "is-invalid", className)}
      {...props}
    >
      {placeholder && (
        <option value="" disabled>
          {placeholder}
        </option>
      )}
      {options
        ? options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))
        : children}
    </select>
  );

  if (!label) return selectEl;

  return (
    <FormField
      label={label}
      htmlFor={id}
      hint={hint}
      hintId={hintId}
      error={error}
      errorId={errorId}
      className={fieldClassName}
    >
      {selectEl}
    </FormField>
  );
}

export interface CheckboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  ref?: Ref<HTMLInputElement>;
  label: ReactNode;
  error?: string;
  labelClassName?: string;
  fieldClassName?: string;
}

/**
 * Accessible checkbox control with automatic `aria-invalid`, `aria-describedby`,
 * and canonical `FieldError` wiring.
 */
export function Checkbox({
  ref,
  id: providedId,
  label,
  error,
  labelClassName,
  fieldClassName,
  "aria-describedby": ariaDescribedBy,
  ...props
}: CheckboxProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const errorId = `${id}-error`;
  const describedBy = cn(ariaDescribedBy, error ? errorId : undefined) || undefined;

  return (
    <div className={fieldClassName}>
      <label className={labelClassName} htmlFor={id}>
        <input
          ref={ref}
          id={id}
          type="checkbox"
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          {...props}
        />
        <span>{label}</span>
      </label>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
