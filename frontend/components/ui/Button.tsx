"use client";

import Link, { type LinkProps } from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { CheckIcon } from "./Icons";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive" | "icon";
export type ButtonSize = "md" | "sm";
type ButtonTone = "default" | "on-dark";
export type ButtonStatus = "idle" | "pending" | "done";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  ghost: "btn-ghost",
  destructive: "btn-destructive",
  icon: "btn-icon",
};

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Use `on-dark` over photography or dark surfaces for WCAG-safe inverted contrast. */
  tone?: ButtonTone;
  fullWidth?: boolean;
  /** Controlled status for grid-locked zero-CLS transitions. */
  status?: ButtonStatus;
  /** Label displayed in the `pending` layer (shown only after the 400ms Doherty threshold). */
  pendingLabel?: string;
  /** Label displayed in the `done` layer. */
  doneLabel?: string;
  /** Show the checkmark SVG in the `done` state (default true). */
  showDoneCheck?: boolean;
  /** Milliseconds to hold the `done` state before returning to `idle` when using async `onClick`. */
  doneDurationMs?: number;
  /** Supports synchronous or Promise-returning handlers for automatic Doherty-threshold lifecycle. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void | Promise<unknown>;
  children: ReactNode;
}

/**
 * Canonical Trava Button with 5 variants, 2 sizes (44px Fitts's Law hit-target floor),
 * and optional grid-stacked zero-CLS stateful lifecycle (idle -> pending >400ms -> done).
 */
export function Button({
  variant = "primary",
  size = "md",
  tone = "default",
  fullWidth = false,
  status: controlledStatus,
  pendingLabel,
  doneLabel,
  showDoneCheck = true,
  doneDurationMs = 1600,
  onClick,
  disabled,
  type = "button",
  className,
  children,
  ...props
}: ButtonProps) {
  const [internalStatus, setInternalStatus] = useState<ButtonStatus>("idle");
  const [isBusy, setIsBusy] = useState(false);
  const dohertyTimerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (dohertyTimerRef.current !== null) window.clearTimeout(dohertyTimerRef.current);
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  const isStateful =
    controlledStatus !== undefined ||
    pendingLabel !== undefined ||
    doneLabel !== undefined;

  const activeStatus = controlledStatus ?? internalStatus;
  const isLocked =
    activeStatus === "pending" || activeStatus === "done" || isBusy;

  const handleClick = useCallback(
    async (event: MouseEvent<HTMLButtonElement>) => {
      if (disabled || isLocked || !onClick) return;

      const result = onClick(event);
      if (
        !isStateful ||
        controlledStatus !== undefined ||
        !(result instanceof Promise)
      ) {
        return;
      }

      setIsBusy(true);
      if (pendingLabel) {
        dohertyTimerRef.current = window.setTimeout(() => {
          if (mountedRef.current) setInternalStatus("pending");
        }, DESIGN_TOKENS.DOHERTY_THRESHOLD_MS);
      }

      try {
        await result;
        if (dohertyTimerRef.current !== null) {
          window.clearTimeout(dohertyTimerRef.current);
          dohertyTimerRef.current = null;
        }
        if (!mountedRef.current) return;

        if (doneLabel) {
          setInternalStatus("done");
          resetTimerRef.current = window.setTimeout(() => {
            if (mountedRef.current) {
              setInternalStatus("idle");
              setIsBusy(false);
            }
          }, doneDurationMs);
        } else {
          setInternalStatus("idle");
          setIsBusy(false);
        }
      } catch (err) {
        if (dohertyTimerRef.current !== null) {
          window.clearTimeout(dohertyTimerRef.current);
          dohertyTimerRef.current = null;
        }
        if (mountedRef.current) {
          setInternalStatus("idle");
          setIsBusy(false);
        }
        throw err;
      }
    },
    [controlledStatus, disabled, doneDurationMs, doneLabel, isLocked, isStateful, onClick, pendingLabel],
  );

  return (
    <button
      type={type}
      disabled={disabled}
      aria-disabled={isLocked ? "true" : undefined}
      aria-busy={activeStatus === "pending" || (isBusy && activeStatus !== "done") ? "true" : undefined}
      data-state={isStateful ? activeStatus : undefined}
      onClick={handleClick}
      className={cn(
        "btn",
        VARIANT_CLASS[variant],
        size === "sm" && variant !== "icon" && "btn-sm",
        tone === "on-dark" && "btn-on-dark",
        fullWidth && "btn-block",
        isStateful && "btn-stateful",
        className,
      )}
      {...props}
    >
      {isStateful ? (
        <>
          <span
            className="btn-layer is-idle"
            aria-hidden={activeStatus !== "idle" ? "true" : undefined}
          >
            {children}
          </span>
          {pendingLabel && (
            <span
              className="btn-layer is-pending"
              aria-hidden={activeStatus !== "pending" ? "true" : undefined}
            >
              <Spinner />
              {pendingLabel}
            </span>
          )}
          {doneLabel && (
            <span
              className="btn-layer is-done"
              aria-hidden={activeStatus !== "done" ? "true" : undefined}
            >
              {showDoneCheck && <CheckIcon className="btn-check" />}
              {doneLabel}
            </span>
          )}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export interface ButtonLinkProps
  extends LinkProps,
    Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> {
  variant?: Exclude<ButtonVariant, "icon">;
  size?: ButtonSize;
  /** Use `on-dark` over photography or dark surfaces for WCAG-safe inverted contrast. */
  tone?: ButtonTone;
  fullWidth?: boolean;
  /** Render a native `<a>` instead of `next/link` (e.g. for API file downloads). */
  native?: boolean;
  children: ReactNode;
}

/**
 * Semantic Next.js navigation link (or native download anchor) styled identically to `Button`.
 */
export function ButtonLink({
  variant = "primary",
  size = "md",
  tone = "default",
  fullWidth = false,
  native = false,
  className,
  children,
  ...props
}: ButtonLinkProps) {
  const classes = cn(
    "btn",
    VARIANT_CLASS[variant],
    size === "sm" && "btn-sm",
    tone === "on-dark" && "btn-on-dark",
    fullWidth && "btn-block",
    className,
  );

  if (native || props.download !== undefined) {
    const {
      href,
      replace: _replace,
      scroll: _scroll,
      shallow: _shallow,
      passHref: _passHref,
      prefetch: _prefetch,
      locale: _locale,
      ...anchorProps
    } = props;
    void _replace;
    void _scroll;
    void _shallow;
    void _passHref;
    void _prefetch;
    void _locale;
    return (
      <a
        href={typeof href === "string" ? href : String(href)}
        className={classes}
        {...anchorProps}
      >
        {children}
      </a>
    );
  }

  return (
    <Link className={classes} {...props}>
      {children}
    </Link>
  );
}

interface IconToggleButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> {
  pressed?: boolean;
  defaultPressed?: boolean;
  onPressedChange?: (pressed: boolean) => void;
  /** Use `card-nested` inside stretched-link cards to elevate above the card anchor (`z-index: 2`). */
  surface?: "standalone" | "card-nested";
  "aria-label": string;
  children: ReactNode;
}

/**
 * Stateful toggle icon button (e.g. bookmark, like) using `aria-pressed`.
 */
function IconToggleButton({
  pressed: controlledPressed,
  defaultPressed = false,
  onPressedChange,
  surface = "standalone",
  onClick,
  className,
  children,
  ...props
}: IconToggleButtonProps) {
  const [uncontrolledPressed, setUncontrolledPressed] = useState(defaultPressed);
  const isPressed = controlledPressed ?? uncontrolledPressed;

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (surface === "card-nested") {
      event.stopPropagation();
    }
    const next = !isPressed;
    if (controlledPressed === undefined) {
      setUncontrolledPressed(next);
    }
    onPressedChange?.(next);
    onClick?.(event);
  };

  return (
    <button
      type="button"
      aria-pressed={isPressed}
      onClick={handleClick}
      className={cn(
        surface === "card-nested" ? "card-nested-action" : "btn btn-icon",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

type LinkButtonTone = ButtonTone | "quiet";

export type LinkButtonProps =
  | ({
      href: LinkProps["href"];
      tone?: LinkButtonTone;
      className?: string;
      children: ReactNode;
    } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">)
  | ({
      href?: undefined;
      tone?: LinkButtonTone;
    } & ButtonHTMLAttributes<HTMLButtonElement>);

/**
 * Inline editorial link-styled action (`.link-btn`) with 44px expanded hit target.
 * Renders `<Link>` when `href` is provided, otherwise `<button>`.
 */
export function LinkButton(props: LinkButtonProps) {
  if ("href" in props && props.href !== undefined) {
    const { href, tone = "default", className, children, ...rest } = props;
    return (
      <Link
        href={href}
        className={cn(
          "link-btn",
          tone === "on-dark" && "link-btn-on-dark",
          tone === "quiet" && "link-btn-quiet",
          className,
        )}
        {...rest}
      >
        {children}
      </Link>
    );
  }
  const { type = "button", tone = "default", className, children, ...rest } = props;
  return (
    <button
      type={type}
      className={cn(
        "link-btn",
        tone === "on-dark" && "link-btn-on-dark",
        tone === "quiet" && "link-btn-quiet",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
