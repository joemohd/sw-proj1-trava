"use client";

import "@/styles/role-workspace.css";
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { Button, SkeletonBlock, useToast } from "@/components/ui";
import {
  ApiError,
  getMyHotel,
  updateHotelPolicies,
  type MyHotelProfile,
} from "@/lib/api";
import {
  CancellationTiersEditor,
  DropdownSelect,
  ErrorPanel,
  focusFirstInvalidField,
  ProviderDeactivatedBanner,
  RolePageHeader,
  validateCancellationTiers,
  type CancellationTierDraft,
} from "../shared";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const HALF_HOUR_OPTIONS = Array.from({ length: 48 }, (_, idx) => {
  const h = String(Math.floor(idx / 2)).padStart(2, "0");
  let m = "30";
  if (idx % 2 === 0) {
    m = "00";
  }
  const val = `${h}:${m}`;
  return { value: val, label: val };
});

export function HotelPoliciesView() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hotel, setHotel] = useState<MyHotelProfile | null>(null);

  const [checkInTime, setCheckInTime] = useState("14:00");
  const [checkOutTime, setCheckOutTime] = useState("11:00");
  const [tiers, setTiers] = useState<CancellationTierDraft[]>([]);
  const [timeErrors, setTimeErrors] = useState<Record<string, string>>({});
  const [tiersError, setTiersError] = useState<string | undefined>(undefined);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadPolicies = useCallback(async (signal?: AbortSignal) => {
    try {
      const myHotel = await getMyHotel({ signal });
      if (signal?.aborted) {
        return;
      }
      setHotel(myHotel);
      setError(null);
      setCheckInTime(myHotel.checkInTime ?? "14:00");
      setCheckOutTime(myHotel.checkOutTime ?? "11:00");
      setTiers(
        (myHotel.cancellationTiers ?? []).map((t, idx) => ({
          id: `tier-${idx}-${t.daysBeforeCheckIn}`,
          daysBefore: String(t.daysBeforeCheckIn),
          refundPercentage: String(t.refundPercentage),
        })),
      );
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Could not load hotel policies.");
      }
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

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!hotel) {
      return;
    }

    const errs: Record<string, string> = {};
    if (!TIME_PATTERN.test(checkInTime)) {
      errs.checkInTime = "Use 24-hour HH:mm format (e.g. 14:00).";
    }
    if (!TIME_PATTERN.test(checkOutTime)) {
      errs.checkOutTime = "Use 24-hour HH:mm format (e.g. 11:00).";
    }
    const tierResult = validateCancellationTiers(tiers, "Days before check-in");

    if (Object.keys(errs).length > 0 || tierResult.error || !tierResult.tiers) {
      setTimeErrors(errs);
      setTiersError(tierResult.error);
      focusFirstInvalidField(e.currentTarget);
      return;
    }

    setTimeErrors({});
    setTiersError(undefined);
    setSubmitError(null);
    setSaving(true);
    try {
      await updateHotelPolicies(hotel.id, {
        checkInTime,
        checkOutTime,
        cancellationTiers: tierResult.tiers.map((t) => ({
          daysBeforeCheckIn: t.daysBefore,
          refundPercentage: t.refundPercentage,
        })),
      });
      toast("Hotel check-in/out and cancellation policies saved");
    } catch (err) {
      let message = "Could not save hotel policies.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setSubmitError(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthenticatedShell
      allowedRoles={["hotel moderator"]}
      mainLabel="Hotel policies"
    >
      {() => {
        let checkInOptions = HALF_HOUR_OPTIONS;
        if (
          checkInTime &&
          !HALF_HOUR_OPTIONS.some((o) => o.value === checkInTime)
        ) {
          checkInOptions = [
            { value: checkInTime, label: checkInTime },
            ...HALF_HOUR_OPTIONS,
          ];
        }

        let checkOutOptions = HALF_HOUR_OPTIONS;
        if (
          checkOutTime &&
          !HALF_HOUR_OPTIONS.some((o) => o.value === checkOutTime)
        ) {
          checkOutOptions = [
            { value: checkOutTime, label: checkOutTime },
            ...HALF_HOUR_OPTIONS,
          ];
        }

        let saveButtonStatus: "pending" | "idle" = "idle";
        if (saving) {
          saveButtonStatus = "pending";
        }

        let policiesContent: ReactNode;
        if (loading) {
          policiesContent = <SkeletonBlock className="role-skeleton-lg" />;
        } else if (error) {
          policiesContent = (
            <ErrorPanel message={error} onRetry={handleRetry} />
          );
        } else {
          policiesContent = (
            <form
              className="role-panel role-form-stack"
              noValidate
              onSubmit={(e) => void handleSave(e)}
            >
              {submitError && (
                <div className="role-dialog-error" role="alert">
                  {submitError}
                </div>
              )}
              <div className="role-panel-head">
                <div>
                  <h2 className="role-panel-title">
                    Standard Check-in & Check-out
                  </h2>
                  <p className="role-panel-desc">
                    Displayed on the hotel detail page and guest booking
                    confirmations.
                  </p>
                </div>
              </div>

              <div className="role-form-grid-2">
                <DropdownSelect
                  label="Standard check-in time"
                  value={checkInTime}
                  options={checkInOptions}
                  onChange={(value) => {
                    setCheckInTime(value);
                    setTimeErrors((previous) => ({ ...previous, checkInTime: "" }));
                  }}
                  error={timeErrors.checkInTime}
                />
                <DropdownSelect
                  label="Standard check-out time"
                  value={checkOutTime}
                  options={checkOutOptions}
                  onChange={(value) => {
                    setCheckOutTime(value);
                    setTimeErrors((previous) => ({ ...previous, checkOutTime: "" }));
                  }}
                  error={timeErrors.checkOutTime}
                />
              </div>

              <div className="role-panel-head pt-4">
                <div>
                  <h2 className="role-panel-title">
                    Cancellation Refund Tiers
                  </h2>
                  <p className="role-panel-desc">
                    Configure refund percentages based on days remaining before
                    check-in.
                  </p>
                </div>
              </div>

              <CancellationTiersEditor
                tiers={tiers}
                onChange={(next) => {
                  setTiers(next);
                  if (tiersError) {
                    setTiersError(undefined);
                  }
                }}
                daysLabel="Days before check-in"
                helperText="Refunds use the tier with the highest day threshold not exceeding the days remaining before check-in. If no tier applies, the refund is 0%."
                error={tiersError}
                disabled={saving}
              />

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  status={saveButtonStatus}
                  pendingLabel="Saving…"
                >
                  Save policies
                </Button>
              </div>
            </form>
          );
        }

        let deactivatedBanner: ReactNode = null;
        if (hotel?.status === "deactivated") {
          deactivatedBanner = (
            <ProviderDeactivatedBanner
              provider="hotel"
              providerName={hotel.name}
            />
          );
        }

        return (
          <div className="role-shell">
            <RolePageHeader
              kicker="Hotel Operations · Policies"
              title="Check-in, Check-out & Cancellation"
              subtitle="Set standard check-in/check-out hours and day-threshold cancellation refund tiers for your hotel."
              banner={deactivatedBanner}
            />

            <div className="role-workspace">
              <div className="app-container max-w-4xl">{policiesContent}</div>
            </div>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
