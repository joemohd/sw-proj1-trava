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

export interface CancellationTiersValidationResult {
  tiers?: ValidatedCancellationTier[];
  error?: string;
}

export function validateCancellationTiers(
  drafts: CancellationTierDraft[],
  daysLabel: string,
): CancellationTiersValidationResult {
  const seen = new Set<number>();
  const parsed: ValidatedCancellationTier[] = [];

  for (let i = 0; i < drafts.length; i++) {
    const row = drafts[i];
    const days = Number(row.daysBefore);
    const pct = Number(row.refundPercentage);

    if (
      row.daysBefore.trim() === "" ||
      !Number.isInteger(days) ||
      days < 0
    ) {
      return {
        error: `Tier ${i + 1}: ${daysLabel} must be a whole number of 0 or more.`,
      };
    }
    if (
      row.refundPercentage.trim() === "" ||
      !Number.isInteger(pct) ||
      pct < 0 ||
      pct > 100
    ) {
      return {
        error: `Tier ${i + 1}: refund percentage must be a whole number from 0 to 100.`,
      };
    }
    if (seen.has(days)) {
      return {
        error: `Duplicate threshold of ${days} days. Each tier must have a unique day threshold.`,
      };
    }
    seen.add(days);
    parsed.push({ daysBefore: days, refundPercentage: pct });
  }

  parsed.sort((a, b) => a.daysBefore - b.daysBefore);
  return { tiers: parsed };
}

export interface CancellationTiersEditorProps {
  tiers: CancellationTierDraft[];
  onChange: (next: CancellationTierDraft[]) => void;
  daysLabel: string;
  helperText: string;
  error?: string;
  disabled?: boolean;
  maxTiers?: number;
}

export function CancellationTiersEditor({
  tiers,
  onChange,
  daysLabel,
  helperText,
  error,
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
    onChange(
      tiers.map((tier) => {
        if (tier.id === id) {
          return { ...tier, [field]: value };
        }
        return tier;
      }),
    );
  };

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
        {tiers.map((tier) => (
          <div key={tier.id} className="tier-row">
            <Input
              type="number"
              min={0}
              step={1}
              label={daysLabel}
              placeholder="e.g. 7"
              value={tier.daysBefore}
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
              disabled={disabled}
              onClick={() => handleRemove(tier.id)}
            >
              Remove
            </Button>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="role-form-stack">
      <p className="m-0 text-sm text-text-secondary">{helperText}</p>

      {tiersContent}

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
