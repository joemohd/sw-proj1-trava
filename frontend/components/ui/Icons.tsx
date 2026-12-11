import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type IconName =
  | "plane"
  | "hotel"
  | "map"
  | "book-open"
  | "pen-line"
  | "search"
  | "calendar"
  | "wallet"
  | "bell"
  | "mail"
  | "download"
  | "arrow-right"
  | "swap"
  | "close"
  | "check"
  | "menu"
  | "eye-open"
  | "eye-closed";

export interface IconProps extends HTMLAttributes<HTMLSpanElement> {
  size?: number;
}

interface SvgIconProps extends IconProps {
  name: IconName;
}

function SvgIcon({
  name,
  size = 16,
  className,
  style,
  ...props
}: SvgIconProps) {
  const url = `url("/icons/${name}.svg")`;
  return (
    <span
      aria-hidden="true"
      className={cn("ui-icon", className)}
      style={{
        width: size,
        height: size,
        WebkitMaskImage: url,
        maskImage: url,
        ...style,
      }}
      {...props}
    />
  );
}

export function PlaneIcon({ size = 16, ...props }: IconProps) {
  return <SvgIcon name="plane" size={size} {...props} />;
}

export function HotelIcon({ size = 16, ...props }: IconProps) {
  return <SvgIcon name="hotel" size={size} {...props} />;
}

export function MapIcon({ size = 16, ...props }: IconProps) {
  return <SvgIcon name="map" size={size} {...props} />;
}

export function BookOpenIcon({ size = 16, ...props }: IconProps) {
  return <SvgIcon name="book-open" size={size} {...props} />;
}

export function PenLineIcon({ size = 16, ...props }: IconProps) {
  return <SvgIcon name="pen-line" size={size} {...props} />;
}

export function SearchIcon({ size = 16, ...props }: IconProps) {
  return <SvgIcon name="search" size={size} {...props} />;
}

export function CalendarIcon({ size = 15, ...props }: IconProps) {
  return <SvgIcon name="calendar" size={size} {...props} />;
}

export function WalletIcon({ size = 15, ...props }: IconProps) {
  return <SvgIcon name="wallet" size={size} {...props} />;
}

export function BellIcon({ size = 15, ...props }: IconProps) {
  return <SvgIcon name="bell" size={size} {...props} />;
}

export function MailIcon({ size = 15, ...props }: IconProps) {
  return <SvgIcon name="mail" size={size} {...props} />;
}

export function DownloadIcon({ size = 14, ...props }: IconProps) {
  return <SvgIcon name="download" size={size} {...props} />;
}

export function ArrowRightIcon({ size = 14, ...props }: IconProps) {
  return <SvgIcon name="arrow-right" size={size} {...props} />;
}

export function SwapIcon({ size = 15, ...props }: IconProps) {
  return <SvgIcon name="swap" size={size} {...props} />;
}

export function CloseIcon({ size = 16, ...props }: IconProps) {
  return <SvgIcon name="close" size={size} {...props} />;
}

export function CheckIcon({ size = 16, ...props }: IconProps) {
  return <SvgIcon name="check" size={size} {...props} />;
}

export function MenuIcon({ size = 18, ...props }: IconProps) {
  return <SvgIcon name="menu" size={size} {...props} />;
}

export function EyeOpenIcon({ size = 18, ...props }: IconProps) {
  return <SvgIcon name="eye-open" size={size} {...props} />;
}

export function EyeClosedIcon({ size = 18, ...props }: IconProps) {
  return <SvgIcon name="eye-closed" size={size} {...props} />;
}

export interface HeartIconProps extends IconProps {
  filled?: boolean;
}

export function HeartIcon({ size = 16, filled = false, className, ...props }: HeartIconProps) {
  let fillColor = "none";
  if (filled) {
    fillColor = "currentColor";
  }
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex items-center justify-center shrink-0", className)}
      {...props}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={fillColor}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
      </svg>
    </span>
  );
}
