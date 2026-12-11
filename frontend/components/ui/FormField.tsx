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

;

export interface FieldErrorProps {
  id?: string;
  message?: string;
}

export function FieldError({ id, message }: FieldErrorProps) {
  if (!message) {
    return null;
  }
  return (
    <div id={id} className="field-error is-visible" role="alert">
      <span className="error-icon" aria-hidden="true">
        !
      </span>
      <span>{message}</span>
    </div>
  );
}

export interface FormFieldCounter {
  current: number;
  max: number;
}

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  status?: string;
  counter?: FormFieldCounter;
  hintId?: string;
  errorId?: string;
  className?: string;
  children: ReactNode;
}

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
  let isNearLimit = false;
  if (counter) {
    isNearLimit = counter.current >= counter.max * 0.85;
  }

  let headerContent: ReactNode;
  if (hasHeaderMeta) {
    headerContent = (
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
    );
  } else {
    headerContent = (
      <label className="field-label" htmlFor={htmlFor}>
        {label}
      </label>
    );
  }

  return (
    <div className={cn("field", className)}>
      {headerContent}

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
  error?: string;
  validationMessage?: string;
  disableNativeValidation?: boolean;
  normalize?: "phone" | ((value: string) => string);
  onNormalized?: (value: string) => void;
  invalid?: boolean;
  valid?: boolean;
  endAdornment?: ReactNode;
  inputWrapperClassName?: string;
  afterInput?: ReactNode;
  fieldClassName?: string;
}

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
  let hintId: string | undefined = undefined;
  if (hint) {
    hintId = `${id}-hint`;
  }
  const errorId = `${id}-error`;

  const [touchedInvalid, setTouchedInvalid] = useState(false);
  const [nativeMsg, setNativeMsg] = useState<string | undefined>(undefined);
  const [statusMsg, setStatusMsg] = useState<string | undefined>(undefined);

  let nativeOrValidationError: string | undefined = undefined;
  if (!disableNativeValidation && touchedInvalid) {
    nativeOrValidationError = validationMessage ?? nativeMsg;
  }
  const activeError = externalError ?? nativeOrValidationError;
  const isInvalid = externalInvalid ?? Boolean(activeError);

  const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
    const el = event.currentTarget;

    if (normalize) {
      const raw = el.value;
      let normalized: string;
      if (normalize === "phone") {
        normalized = normalizePhoneNumber(raw);
      } else {
        normalized = normalize(raw);
      }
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
    if (statusMsg) {
      setStatusMsg(undefined);
    }
    onChange?.(event);
  };

  let activeErrorId: string | undefined = undefined;
  if (activeError) {
    activeErrorId = errorId;
  }
  const describedBy = cn(
    ariaDescribedBy,
    hintId,
    activeErrorId,
  ) || undefined;

  let ariaInvalid: "true" | undefined = undefined;
  if (isInvalid) {
    ariaInvalid = "true";
  }

  const inputEl = (
    <input
      ref={ref}
      id={id}
      aria-invalid={ariaInvalid}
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

  let controlEl: ReactNode = inputEl;
  if (endAdornment) {
    controlEl = (
      <div className={inputWrapperClassName}>
        {inputEl}
        {endAdornment}
      </div>
    );
  }

  if (!label) {
    if (!activeError && !afterInput) {
      return controlEl;
    }
    return (
      <div className={cn("field", fieldClassName)}>
        {controlEl}
        {afterInput}
        {activeError && <FieldError id={errorId} message={activeError} />}
      </div>
    );
  }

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
  let hintId: string | undefined = undefined;
  if (hint) {
    hintId = `${id}-hint`;
  }
  const errorId = `${id}-error`;

  let initialLength = 0;
  if (typeof defaultValue === "string") {
    initialLength = defaultValue.length;
  }
  const [uncontrolledLength, setUncontrolledLength] = useState(initialLength);
  let currentLength = uncontrolledLength;
  if (typeof value === "string") {
    currentLength = value.length;
  }

  const isInvalid = externalInvalid ?? Boolean(error);
  let activeErrorId: string | undefined = undefined;
  if (error) {
    activeErrorId = errorId;
  }
  const describedBy = cn(
    ariaDescribedBy,
    hintId,
    activeErrorId,
  ) || undefined;

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    if (value === undefined) {
      setUncontrolledLength(event.currentTarget.value.length);
    }
    onChange?.(event);
  };

  let ariaInvalid: "true" | undefined = undefined;
  if (isInvalid) {
    ariaInvalid = "true";
  }

  const textareaEl = (
    <textarea
      id={id}
      maxLength={maxLength}
      value={value}
      defaultValue={defaultValue}
      aria-invalid={ariaInvalid}
      aria-describedby={describedBy}
      onChange={handleChange}
      className={cn("input textarea", isInvalid && "is-invalid", className)}
      {...props}
    />
  );

  if (!label) {
    return textareaEl;
  }

  let counter: FormFieldCounter | undefined = undefined;
  if (showCounter && maxLength) {
    counter = { current: currentLength, max: maxLength };
  }

  return (
    <FormField
      label={label}
      htmlFor={id}
      hint={hint}
      hintId={hintId}
      error={error}
      errorId={errorId}
      counter={counter}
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
  let hintId: string | undefined = undefined;
  if (hint) {
    hintId = `${id}-hint`;
  }
  const errorId = `${id}-error`;
  const isInvalid = externalInvalid ?? Boolean(error);
  let activeErrorId: string | undefined = undefined;
  if (error) {
    activeErrorId = errorId;
  }
  const describedBy = cn(
    ariaDescribedBy,
    hintId,
    activeErrorId,
  ) || undefined;

  let ariaInvalid: "true" | undefined = undefined;
  if (isInvalid) {
    ariaInvalid = "true";
  }

  let selectContent: ReactNode = children;
  if (options) {
    selectContent = options.map((opt) => (
      <option key={opt.value} value={opt.value} disabled={opt.disabled}>
        {opt.label}
      </option>
    ));
  }

  const selectEl = (
    <select
      ref={ref}
      id={id}
      aria-invalid={ariaInvalid}
      aria-describedby={describedBy}
      className={cn("input select", isInvalid && "is-invalid", className)}
      {...props}
    >
      {placeholder && (
        <option value="" disabled>
          {placeholder}
        </option>
      )}
      {selectContent}
    </select>
  );

  if (!label) {
    return selectEl;
  }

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
  let activeErrorId: string | undefined = undefined;
  if (error) {
    activeErrorId = errorId;
  }
  const describedBy = cn(ariaDescribedBy, activeErrorId) || undefined;

  let ariaInvalid: "true" | undefined = undefined;
  if (error) {
    ariaInvalid = "true";
  }

  return (
    <div className={fieldClassName}>
      <label className={labelClassName} htmlFor={id}>
        <input
          ref={ref}
          id={id}
          type="checkbox"
          aria-invalid={ariaInvalid}
          aria-describedby={describedBy}
          {...props}
        />
        <span>{label}</span>
      </label>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
