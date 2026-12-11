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

/**
 * Renders a standalone SVG asset from `public/icons/<name>.svg` using CSS
 * masking so it inherits `currentColor` across buttons, links, hover states,
 * and high-contrast modes without embedding `<svg>` markup in TSX.
 */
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
