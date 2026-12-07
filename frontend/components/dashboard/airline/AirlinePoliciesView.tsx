"use client";

import "@/styles/role-workspace.css";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { Button, Input, SkeletonBlock, useToast } from "@/components/ui";
import {
  ApiError,
  getAirlineBaggagePolicy,
  getAirlineCancellationPolicy,
  getMyAirline,
  updateAirlineBaggagePolicy,
  updateAirlineCancellationPolicy,
  type MyAirlineProfile,
} from "@/lib/api";
import {
  CancellationTiersEditor,
  ErrorPanel,
  RolePageHeader,
  validateCancellationTiers,
  type CancellationTierDraft,
} from "../shared";

/**
 * Airline Moderator Baggage & Cancellation Policies (FLT-08, FLT-09, GEN-02).
 */
export function AirlinePoliciesView() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [airline, setAirline] = useState<MyAirlineProfile | null>(null);

  // Extra Baggage Policy (FLT-08)
  const [priceExtraBagDollars, setPriceExtraBagDollars] = useState("");
  const [maxExtraBagCount, setMaxExtraBagCount] = useState("");
  const [baggageErrors, setBaggageErrors] = useState<Record<string, string>>(
    {},
  );
  const [baggageSaving, setBaggageSaving] = useState(false);

  // Cancellation Refund Tiers (FLT-09)
  const [tiers, setTiers] = useState<CancellationTierDraft[]>([]);
  const [tiersError, setTiersError] = useState<string | undefined>(undefined);
  const [tiersSaving, setTiersSaving] = useState(false);

  const loadPolicies = useCallback(async (signal?: AbortSignal) => {
    try {
      const myAirline = await getMyAirline({ signal });
      const [bagPolicy, cancelPolicy] = await Promise.all([
        getAirlineBaggagePolicy(myAirline.id, { signal }),
        getAirlineCancellationPolicy(myAirline.id, { signal }),
      ]);
      if (signal?.aborted) return;
      setAirline(myAirline);
      setError(null);
      setPriceExtraBagDollars(
        bagPolicy.priceExtraBag > 0
          ? (bagPolicy.priceExtraBag / 100).toFixed(2)
          : "",
      );
      setMaxExtraBagCount(String(bagPolicy.maxExtraBagCount ?? 0));
      setTiers(
        cancelPolicy.tiers.map((t, idx) => ({
          id: `tier-${idx}-${t.daysBeforeDeparture}`,
          daysBefore: String(t.daysBeforeDeparture),
          refundPercentage: String(t.refundPercentage),
        })),
      );
    } catch (err) {
      if (signal?.aborted) return;
      setError(
        err instanceof ApiError ? err.message : "Could not load policies.",
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadPolicies(controller.signal));
    return () => controller.abort();
  }, [loadPolicies]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadPolicies();
  };

  const handleSaveBaggage = async (e: FormEvent) => {
    e.preventDefault();
    if (!airline) return;

    const errs: Record<string, string> = {};
    const priceCents = Math.round(Number(priceExtraBagDollars) * 100);
    const maxCount = Number(maxExtraBagCount);

    if (!Number.isFinite(priceCents) || priceCents <= 0) {
      errs.priceExtraBag = "Price per extra bag must be greater than $0.";
    }
    if (!Number.isInteger(maxCount) || maxCount < 0) {
      errs.maxExtraBagCount = "Max extra bags must be a whole number >= 0.";
    }
    if (Object.keys(errs).length > 0) {
      setBaggageErrors(errs);
      return;
    }

    setBaggageErrors({});
    setBaggageSaving(true);
    try {
      await updateAirlineBaggagePolicy(airline.id, {
        priceExtraBag: priceCents,
        maxExtraBagCount: maxCount,
      });
      toast("Extra baggage policy saved.");
    } catch (err) {
      toast(
        err instanceof ApiError
          ? err.message
          : "Could not save extra baggage policy.",
      );
    } finally {
      setBaggageSaving(false);
    }
  };

  const handleSaveCancellation = async (e: FormEvent) => {
    e.preventDefault();
    if (!airline) return;

    const result = validateCancellationTiers(tiers, "Days before departure");
    if (result.error || !result.tiers) {
      setTiersError(result.error);
      return;
    }

    setTiersError(undefined);
    setTiersSaving(true);
    try {
      await updateAirlineCancellationPolicy(
        airline.id,
        result.tiers.map((t) => ({
          daysBeforeDeparture: t.daysBefore,
          refundPercentage: t.refundPercentage,
        })),
      );
      toast("Cancellation refund tiers saved.");
    } catch (err) {
      toast(
        err instanceof ApiError
          ? err.message
          : "Could not save cancellation tiers.",
      );
    } finally {
      setTiersSaving(false);
    }
  };

  return (
    <AuthenticatedShell
      allowedRoles={["airline moderator"]}
      mainLabel="Airline policies"
    >
      {() => (
        <div className="role-shell">
          <RolePageHeader
            kicker="Airline Operations · Policies"
            title="Baggage & Cancellation Policies"
            subtitle="Configure extra baggage pricing and passenger cancellation refund thresholds for your flights."
          />

          <div className="role-workspace">
            <div className="app-container max-w-4xl role-stack">
              {loading ? (
                <SkeletonBlock className="role-skeleton-lg" />
              ) : error ? (
                <ErrorPanel message={error} onRetry={handleRetry} />
              ) : (
                <>
                  {/* Extra Baggage Policy (FLT-08) */}
                  <section className="role-panel">
                    <div className="role-panel-head">
                      <div>
                        <h2 className="role-panel-title">
                          Extra Baggage Policy
                        </h2>
                        <p className="role-panel-desc">
                          Extra bags match each cabin&apos;s maximum bag weight
                          allowance.
                        </p>
                      </div>
                    </div>
                    <form
                      className="role-form-stack"
                      noValidate
                      onSubmit={(e) => void handleSaveBaggage(e)}
                    >
                      <div className="role-form-grid-2">
                        <Input
                          type="number"
                          step="0.01"
                          min={0.01}
                          label="Price per extra bag (USD)"
                          placeholder="e.g. 35.00"
                          value={priceExtraBagDollars}
                          onChange={(e) =>
                            setPriceExtraBagDollars(e.target.value)
                          }
                          error={baggageErrors.priceExtraBag}
                          disableNativeValidation
                        />
                        <Input
                          type="number"
                          step={1}
                          min={0}
                          label="Max extra bags per passenger"
                          placeholder="e.g. 2"
                          value={maxExtraBagCount}
                          onChange={(e) => setMaxExtraBagCount(e.target.value)}
                          error={baggageErrors.maxExtraBagCount}
                          disableNativeValidation
                        />
                      </div>
                      <div>
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          status={baggageSaving ? "pending" : "idle"}
                          pendingLabel="Saving…"
                        >
                          Save baggage policy
                        </Button>
                      </div>
                    </form>
                  </section>

                  {/* Cancellation Refund Tiers (FLT-09) */}
                  <section className="role-panel">
                    <div className="role-panel-head">
                      <div>
                        <h2 className="role-panel-title">
                          Cancellation Refund Tiers
                        </h2>
                        <p className="role-panel-desc">
                          Define refund percentages based on how many days
                          remain before departure.
                        </p>
                      </div>
                    </div>
                    <form
                      className="role-form-stack"
                      noValidate
                      onSubmit={(e) => void handleSaveCancellation(e)}
                    >
                      <CancellationTiersEditor
                        tiers={tiers}
                        onChange={(next) => {
                          setTiers(next);
                          if (tiersError) setTiersError(undefined);
                        }}
                        daysLabel="Days before departure"
                        helperText="Refunds use the tier with the highest day threshold not exceeding the days remaining before departure. If no tier applies, the refund is 0%."
                        error={tiersError}
                        disabled={tiersSaving}
                      />
                      <div>
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          status={tiersSaving ? "pending" : "idle"}
                          pendingLabel="Saving…"
                        >
                          Save cancellation tiers
                        </Button>
                      </div>
                    </form>
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </AuthenticatedShell>
  );
}
