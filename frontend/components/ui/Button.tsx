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
  tone?: ButtonTone;
  fullWidth?: boolean;
  status?: ButtonStatus;
  pendingLabel?: string;
  doneLabel?: string;
  showDoneCheck?: boolean;
  doneDurationMs?: number;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void | Promise<unknown>;
  children: ReactNode;
}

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
  const [controlledPendingVisible, setControlledPendingVisible] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const dohertyTimerRef = useRef<number | null>(null);
  const controlledDohertyTimerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (dohertyTimerRef.current !== null) {
        window.clearTimeout(dohertyTimerRef.current);
      }
      if (controlledDohertyTimerRef.current !== null) {
        window.clearTimeout(controlledDohertyTimerRef.current);
      }
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (controlledDohertyTimerRef.current !== null) {
      window.clearTimeout(controlledDohertyTimerRef.current);
      controlledDohertyTimerRef.current = null;
    }
    if (controlledStatus === "pending") {
      controlledDohertyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setControlledPendingVisible(true);
        }
      }, DESIGN_TOKENS.DOHERTY_THRESHOLD_MS);
    } else {
      controlledDohertyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setControlledPendingVisible(false);
        }
      }, 0);
    }
    return () => {
      if (controlledDohertyTimerRef.current !== null) {
        window.clearTimeout(controlledDohertyTimerRef.current);
        controlledDohertyTimerRef.current = null;
      }
    };
  }, [controlledStatus]);

  const isStateful =
    controlledStatus !== undefined ||
    pendingLabel !== undefined ||
    doneLabel !== undefined;

  let activeStatus: ButtonStatus;
  if (controlledStatus !== undefined) {
    if (controlledStatus === "pending" && !controlledPendingVisible) {
      activeStatus = "idle";
    } else {
      activeStatus = controlledStatus;
    }
  } else {
    activeStatus = internalStatus;
  }
  const isLocked =
    controlledStatus === "pending" ||
    controlledStatus === "done" ||
    internalStatus === "pending" ||
    internalStatus === "done" ||
    isBusy;

  const handleClick = useCallback(
    async (event: MouseEvent<HTMLButtonElement>) => {
      if (disabled || isLocked) {
        event.preventDefault();
        return;
      }
      if (!onClick) {
        return;
      }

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
          if (mountedRef.current) {
            setInternalStatus("pending");
          }
        }, DESIGN_TOKENS.DOHERTY_THRESHOLD_MS);
      }

      try {
        await result;
        if (dohertyTimerRef.current !== null) {
          window.clearTimeout(dohertyTimerRef.current);
          dohertyTimerRef.current = null;
        }
        if (!mountedRef.current) {
          return;
        }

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

  let ariaDisabled: "true" | undefined;
  if (isLocked) {
    ariaDisabled = "true";
  }

  let ariaBusy: "true" | undefined;
  if (
    controlledStatus === "pending" ||
    activeStatus === "pending" ||
    (isBusy && activeStatus !== "done")
  ) {
    ariaBusy = "true";
  }

  let dataState: ButtonStatus | undefined;
  if (isStateful) {
    dataState = activeStatus;
  }

  let buttonContent: ReactNode = children;
  if (isStateful) {
    let idleAriaHidden: "true" | undefined;
    if (activeStatus !== "idle") {
      idleAriaHidden = "true";
    }
    let pendingAriaHidden: "true" | undefined;
    if (activeStatus !== "pending") {
      pendingAriaHidden = "true";
    }
    let doneAriaHidden: "true" | undefined;
    if (activeStatus !== "done") {
      doneAriaHidden = "true";
    }
    buttonContent = (
      <>
        <span
          className="btn-layer is-idle"
          aria-hidden={idleAriaHidden}
        >
          {children}
        </span>
        {pendingLabel && (
          <span
            className="btn-layer is-pending"
            aria-hidden={pendingAriaHidden}
          >
            <Spinner />
            {pendingLabel}
          </span>
        )}
        {doneLabel && (
          <span
            className="btn-layer is-done"
            aria-hidden={doneAriaHidden}
          >
            {showDoneCheck && <CheckIcon className="btn-check" />}
            {doneLabel}
          </span>
        )}
      </>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled}
      aria-disabled={ariaDisabled}
      aria-busy={ariaBusy}
      data-state={dataState}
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
      {buttonContent}
    </button>
  );
}

export interface ButtonLinkProps
  extends LinkProps,
    Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> {
  variant?: Exclude<ButtonVariant, "icon">;
  size?: ButtonSize;
  tone?: ButtonTone;
  fullWidth?: boolean;
  native?: boolean;
  children: ReactNode;
}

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
    let resolvedHref: string;
    if (typeof href === "string") {
      resolvedHref = href;
    } else {
      resolvedHref = String(href);
    }
    return (
      <a
        href={resolvedHref}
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
  surface?: "standalone" | "card-nested";
  "aria-label": string;
  children: ReactNode;
}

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

  let surfaceClass = "btn btn-icon";
  if (surface === "card-nested") {
    surfaceClass = "card-nested-action";
  }

  return (
    <button
      type="button"
      aria-pressed={isPressed}
      onClick={handleClick}
      className={cn(
        surfaceClass,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

type LinkButtonTone = ButtonTone | "quiet";

interface LinkButtonAnchorProps
  extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: LinkProps["href"];
  tone?: LinkButtonTone;
  className?: string;
  children: ReactNode;
}

interface LinkButtonElementProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  href?: undefined;
  tone?: LinkButtonTone;
}

export type LinkButtonProps = LinkButtonAnchorProps | LinkButtonElementProps;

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
