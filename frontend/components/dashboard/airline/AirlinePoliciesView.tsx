"use client";

import "@/styles/role-workspace.css";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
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
  focusFirstInvalidField,
  ProviderDeactivatedBanner,
  RolePageHeader,
  validateCancellationTiers,
  type CancellationTierDraft,
  type CancellationTierFieldError,
} from "../shared";

export function AirlinePoliciesView() {
  const { toast } = useToast();
  const baggageFormRef = useRef<HTMLFormElement>(null);
  const tiersFormRef = useRef<HTMLFormElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [airline, setAirline] = useState<MyAirlineProfile | null>(null);

  const [priceExtraBagDollars, setPriceExtraBagDollars] = useState("");
  const [maxExtraBagCount, setMaxExtraBagCount] = useState("");
  const [baggageErrors, setBaggageErrors] = useState<Record<string, string>>(
    {},
  );
  const [baggageSubmitError, setBaggageSubmitError] = useState<string | null>(null);
  const [baggageSaving, setBaggageSaving] = useState(false);

  const [tiers, setTiers] = useState<CancellationTierDraft[]>([]);
  const [tiersError, setTiersError] = useState<string | undefined>(undefined);
  const [tierErrors, setTierErrors] = useState<
    Record<string, CancellationTierFieldError>
  >({});
  const [tiersSubmitError, setTiersSubmitError] = useState<string | null>(null);
  const [tiersSaving, setTiersSaving] = useState(false);

  const clearBaggageError = (field: string) => {
    setBaggageErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const clearTierFieldError = (
    tierId: string,
    field: "daysError" | "percentError",
  ) => {
    setTierErrors((prev) => {
      const existing = prev[tierId];
      if (!existing || !existing[field]) {
        return prev;
      }
      const nextRow: CancellationTierFieldError = { ...existing };
      delete nextRow[field];
      const next = { ...prev };
      if (!nextRow.daysError && !nextRow.percentError) {
        delete next[tierId];
      } else {
        next[tierId] = nextRow;
      }
      return next;
    });
  };

  const loadPolicies = useCallback(async (signal?: AbortSignal) => {
    try {
      const myAirline = await getMyAirline({ signal });
      const [bagPolicy, cancelPolicy] = await Promise.all([
        getAirlineBaggagePolicy(myAirline.id, { signal }),
        getAirlineCancellationPolicy(myAirline.id, { signal }),
      ]);
      if (signal?.aborted) {
        return;
      }
      setAirline(myAirline);
      setError(null);
      let formattedBagPrice = "";
      if (bagPolicy.priceExtraBag > 0) {
        formattedBagPrice = (bagPolicy.priceExtraBag / 100).toFixed(2);
      }
      setPriceExtraBagDollars(formattedBagPrice);
      setMaxExtraBagCount(String(bagPolicy.maxExtraBagCount ?? 0));
      setTiers(
        cancelPolicy.tiers.map((t, idx) => ({
          id: `tier-${idx}-${t.daysBeforeDeparture}`,
          daysBefore: String(t.daysBeforeDeparture),
          refundPercentage: String(t.refundPercentage),
        })),
      );
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      let message = "Could not load policies.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setError(message);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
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
    if (!airline) {
      return;
    }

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
      focusFirstInvalidField(baggageFormRef.current);
      return;
    }

    setBaggageErrors({});
    setBaggageSubmitError(null);
    setBaggageSaving(true);
    try {
      await updateAirlineBaggagePolicy(airline.id, {
        priceExtraBag: priceCents,
        maxExtraBagCount: maxCount,
      });
      toast("Extra baggage policy saved");
    } catch (err) {
      let message = "Could not save extra baggage policy.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setBaggageSubmitError(message);
    } finally {
      setBaggageSaving(false);
    }
  };

  const handleSaveCancellation = async (e: FormEvent) => {
    e.preventDefault();
    if (!airline) {
      return;
    }

    const result = validateCancellationTiers(tiers, "Days before departure");
    if (result.error || !result.tiers) {
      setTiersError(result.error);
      setTierErrors(result.tierErrors ?? {});
      focusFirstInvalidField(tiersFormRef.current);
      return;
    }

    setTiersError(undefined);
    setTierErrors({});
    setTiersSubmitError(null);
    setTiersSaving(true);
    try {
      await updateAirlineCancellationPolicy(
        airline.id,
        result.tiers.map((t) => ({
          daysBeforeDeparture: t.daysBefore,
          refundPercentage: t.refundPercentage,
        })),
      );
      const sortedDesc = [...result.tiers].sort(
        (a, b) => b.daysBefore - a.daysBefore,
      );
      setTiers(
        sortedDesc.map((t, idx) => ({
          id: `tier-${idx}-${t.daysBefore}`,
          daysBefore: String(t.daysBefore),
          refundPercentage: String(t.refundPercentage),
        })),
      );
      toast("Cancellation refund tiers saved");
    } catch (err) {
      let message = "Could not save cancellation tiers.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setTiersSubmitError(message);
    } finally {
      setTiersSaving(false);
    }
  };

  let baggageSaveStatus: "pending" | "idle" = "idle";
  if (baggageSaving) {
    baggageSaveStatus = "pending";
  }

  let tiersSaveStatus: "pending" | "idle" = "idle";
  if (tiersSaving) {
    tiersSaveStatus = "pending";
  }

  let content: ReactNode;
  if (loading) {
    content = <SkeletonBlock className="role-skeleton-lg" />;
  } else if (error) {
    content = <ErrorPanel message={error} onRetry={handleRetry} />;
  } else {
    content = (
      <>
        <section className="role-panel">
          <div className="role-panel-head">
            <div>
              <h2 className="role-panel-title">Extra Baggage Policy</h2>
              <p className="role-panel-desc">
                Extra bags match each cabin&apos;s maximum bag weight allowance.
              </p>
            </div>
          </div>
          <form
            ref={baggageFormRef}
            className="role-form-stack"
            noValidate
            onSubmit={(e) => void handleSaveBaggage(e)}
          >
            {baggageSubmitError && (
              <div className="role-dialog-error" role="alert">
                {baggageSubmitError}
              </div>
            )}
            <div className="role-form-grid-2">
              <Input
                type="number"
                step="0.01"
                min={0.01}
                label="Price per extra bag (USD)"
                placeholder="e.g. 35.00"
                value={priceExtraBagDollars}
                onChange={(e) => {
                  setPriceExtraBagDollars(e.target.value);
                  clearBaggageError("priceExtraBag");
                }}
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
                onChange={(e) => {
                  setMaxExtraBagCount(e.target.value);
                  clearBaggageError("maxExtraBagCount");
                }}
                error={baggageErrors.maxExtraBagCount}
                disableNativeValidation
              />
            </div>
            <div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                status={baggageSaveStatus}
                pendingLabel="Saving…"
              >
                Save baggage policy
              </Button>
            </div>
          </form>
        </section>

        <section className="role-panel">
          <div className="role-panel-head">
            <div>
              <h2 className="role-panel-title">Cancellation Refund Tiers</h2>
              <p className="role-panel-desc">
                Define refund percentages based on how many days remain before
                departure.
              </p>
            </div>
          </div>
          <form
            ref={tiersFormRef}
            className="role-form-stack"
            noValidate
            onSubmit={(e) => void handleSaveCancellation(e)}
          >
            {tiersSubmitError && (
              <div className="role-dialog-error" role="alert">
                {tiersSubmitError}
              </div>
            )}
            <CancellationTiersEditor
              tiers={tiers}
              onChange={(next) => {
                setTiers(next);
                if (tiersError) {
                  setTiersError(undefined);
                }
              }}
              daysLabel="Days before departure"
              helperText="Refunds use the tier with the highest day threshold not exceeding the days remaining before departure. If no tier applies, the refund is 0%."
              error={tiersError}
              tierErrors={tierErrors}
              onClearTierError={clearTierFieldError}
              disabled={tiersSaving}
            />
            <div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                status={tiersSaveStatus}
                pendingLabel="Saving…"
              >
                Save cancellation tiers
              </Button>
            </div>
          </form>
        </section>
      </>
    );
  }

  let deactivatedBanner: ReactNode = null;
  if (airline?.status === "deactivated") {
    deactivatedBanner = (
      <ProviderDeactivatedBanner
        provider="airline"
        providerName={airline.name}
      />
    );
  }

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
            banner={deactivatedBanner}
          />

          <div className="role-workspace">
            <div className="app-container max-w-4xl role-stack">
              {content}
            </div>
          </div>
        </div>
      )}
    </AuthenticatedShell>
  );
}
