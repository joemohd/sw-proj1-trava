export function supportsScrollTimeline(): boolean {
  return typeof CSS !== "undefined" && CSS.supports("animation-timeline: scroll()");
}

export function supportsPopover(): boolean {
  return typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype;
}

export function supportsAnchoredPopover(): boolean {
  return (
    supportsPopover() &&
    typeof CSS !== "undefined" &&
    CSS.supports("anchor-name: --a")
  );
}

export function toAnchorName(prefix: string, id: string): string {
  return `--${prefix}-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}
