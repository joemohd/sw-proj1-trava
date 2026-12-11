"use client";

import type { ReactNode } from "react";
import { Button, FieldError, Input } from "@/components/ui";

export interface CancellationTierDraft {
  id: string;
  daysBefore: string;
  refundPercentage: string;
}

export interface ValidatedCancellationTier {
  daysBefore: number;
  refundPercentage: number;
}

export interface CancellationTierFieldError {
  daysError?: string;
  percentError?: string;
}

export interface CancellationTiersValidationResult {
  tiers?: ValidatedCancellationTier[];
  error?: string;
  tierErrors?: Record<string, CancellationTierFieldError>;
}

export function validateCancellationTiers(
  drafts: CancellationTierDraft[],
  daysLabel: string,
): CancellationTiersValidationResult {
  const seenDays = new Map<number, string>();
  const parsed: ValidatedCancellationTier[] = [];
  const tierErrors: Record<string, CancellationTierFieldError> = {};

  for (let i = 0; i < drafts.length; i += 1) {
    const row = drafts[i];
    const days = Number(row.daysBefore);
    const pct = Number(row.refundPercentage);
    const rowErr: CancellationTierFieldError = {};

    const daysValid =
      row.daysBefore.trim() !== "" && Number.isInteger(days) && days >= 0;
    if (!daysValid) {
      rowErr.daysError = `${daysLabel} must be a whole number of 0 or more.`;
    } else if (seenDays.has(days)) {
      rowErr.daysError = `Duplicate threshold of ${days} days. Use a unique day value.`;
    } else {
      seenDays.set(days, row.id);
    }

    const pctValid =
      row.refundPercentage.trim() !== "" &&
      Number.isInteger(pct) &&
      pct >= 0 &&
      pct <= 100;
    if (!pctValid) {
      rowErr.percentError = "Refund percentage must be a whole number from 0 to 100.";
    }

    if (rowErr.daysError || rowErr.percentError) {
      tierErrors[row.id] = rowErr;
    } else {
      parsed.push({ daysBefore: days, refundPercentage: pct });
    }
  }

  if (Object.keys(tierErrors).length > 0) {
    return {
      error: "Please correct the highlighted refund tier fields.",
      tierErrors,
    };
  }

  parsed.sort((a, b) => a.daysBefore - b.daysBefore);
  return { tiers: parsed };
}

interface TierPreviewResult {
  scheduleText: string | null;
  monotonicityWarning: string | null;
}

function buildRefundSchedulePreview(
  drafts: CancellationTierDraft[],
): TierPreviewResult {
  const validByDays = new Map<number, ValidatedCancellationTier>();

  for (const row of drafts) {
    if (row.daysBefore.trim() === "" || row.refundPercentage.trim() === "") {
      continue;
    }
    const days = Number(row.daysBefore);
    const pct = Number(row.refundPercentage);
    if (
      !Number.isInteger(days) ||
      days < 0 ||
      !Number.isInteger(pct) ||
      pct < 0 ||
      pct > 100
    ) {
      continue;
    }
    if (!validByDays.has(days)) {
      validByDays.set(days, { daysBefore: days, refundPercentage: pct });
    }
  }

  const sortedDesc = Array.from(validByDays.values()).sort(
    (a, b) => b.daysBefore - a.daysBefore,
  );

  if (sortedDesc.length === 0) {
    return { scheduleText: null, monotonicityWarning: null };
  }

  const segments: string[] = [];
  for (let i = 0; i < sortedDesc.length; i += 1) {
    const current = sortedDesc[i];
    if (i === 0) {
      segments.push(`≥${current.daysBefore} days: ${current.refundPercentage}%`);
    } else {
      const upper = sortedDesc[i - 1].daysBefore - 1;
      if (upper <= current.daysBefore) {
        segments.push(`${current.daysBefore} days: ${current.refundPercentage}%`);
      } else {
        segments.push(
          `${current.daysBefore}–${upper} days: ${current.refundPercentage}%`,
        );
      }
    }
  }

  const lowest = sortedDesc[sortedDesc.length - 1];
  if (lowest.daysBefore > 0) {
    segments.push(`<${lowest.daysBefore} days: 0%`);
  }

  let monotonicityWarning: string | null = null;
  for (let i = 0; i < sortedDesc.length - 1; i += 1) {
    const longer = sortedDesc[i];
    const shorter = sortedDesc[i + 1];
    if (longer.refundPercentage < shorter.refundPercentage) {
      monotonicityWarning = `Heads up: cancelling ≥${longer.daysBefore} days ahead refunds ${longer.refundPercentage}%, which is less than cancelling ≥${shorter.daysBefore} days ahead (${shorter.refundPercentage}%).`;
      break;
    }
  }

  return {
    scheduleText: segments.join(" · "),
    monotonicityWarning,
  };
}

export interface CancellationTiersEditorProps {
  tiers: CancellationTierDraft[];
  onChange: (next: CancellationTierDraft[]) => void;
  daysLabel: string;
  helperText: string;
  error?: string;
  tierErrors?: Record<string, CancellationTierFieldError>;
  onClearTierError?: (
    tierId: string,
    field: "daysError" | "percentError",
  ) => void;
  disabled?: boolean;
  maxTiers?: number;
}

export function CancellationTiersEditor({
  tiers,
  onChange,
  daysLabel,
  helperText,
  error,
  tierErrors,
  onClearTierError,
  disabled = false,
  maxTiers = 20,
}: CancellationTiersEditorProps) {
  const handleAdd = () => {
    const nextId = `tier-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onChange([...tiers, { id: nextId, daysBefore: "", refundPercentage: "" }]);
  };

  const handleRemove = (id: string) => {
    onChange(tiers.filter((t) => t.id !== id));
  };

  const handleField = (
    id: string,
    field: "daysBefore" | "refundPercentage",
    value: string,
  ) => {
    if (field === "daysBefore") {
      onClearTierError?.(id, "daysError");
    } else {
      onClearTierError?.(id, "percentError");
    }
    onChange(
      tiers.map((tier) => {
        if (tier.id === id) {
          return { ...tier, [field]: value };
        }
        return tier;
      }),
    );
  };

  const preview = buildRefundSchedulePreview(tiers);

  let tiersContent: ReactNode;
  if (tiers.length === 0) {
    tiersContent = (
      <div className="role-panel-recessed text-sm text-text-secondary">
        No refund tiers configured. Cancellations will receive a 0% refund.
      </div>
    );
  } else {
    tiersContent = (
      <div className="tier-list">
        {tiers.map((tier, idx) => {
          const rowErr = tierErrors?.[tier.id];
          let removeAriaLabel = `Remove refund tier ${idx + 1}`;
          if (tier.daysBefore.trim() !== "") {
            removeAriaLabel = `Remove ${tier.daysBefore}-day refund tier`;
          }
          return (
            <div key={tier.id} className="tier-row">
              <Input
                type="number"
                min={0}
                step={1}
                label={daysLabel}
                placeholder="e.g. 7"
                value={tier.daysBefore}
                error={rowErr?.daysError}
                disabled={disabled}
                disableNativeValidation
                onChange={(e) =>
                  handleField(tier.id, "daysBefore", e.target.value)
                }
              />
              <Input
                type="number"
                min={0}
                max={100}
                step={1}
                label="Refund percentage (%)"
                placeholder="e.g. 75"
                value={tier.refundPercentage}
                error={rowErr?.percentError}
                disabled={disabled}
                disableNativeValidation
                onChange={(e) =>
                  handleField(tier.id, "refundPercentage", e.target.value)
                }
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-label={removeAriaLabel}
                disabled={disabled}
                onClick={() => handleRemove(tier.id)}
              >
                Remove
              </Button>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="role-form-stack">
      <p className="m-0 text-sm text-text-secondary">{helperText}</p>

      {tiersContent}

      {preview.scheduleText && (
        <div className="role-tier-preview" aria-live="polite">
          <strong>Effective schedule:</strong> {preview.scheduleText}
        </div>
      )}

      {preview.monotonicityWarning && (
        <div className="role-tier-warning" role="status">
          {preview.monotonicityWarning}
        </div>
      )}

      <FieldError message={error} />

      <div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled || tiers.length >= maxTiers}
          onClick={handleAdd}
        >
          Add refund tier
        </Button>
      </div>
    </div>
  );
}
