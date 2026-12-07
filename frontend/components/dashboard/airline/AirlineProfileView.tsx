"use client";

import "@/styles/role-workspace.css";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { Button, Input, SkeletonBlock, useToast } from "@/components/ui";
import {
  ApiError,
  getMyAirline,
  updateAirlineProfile,
  type MyAirlineProfile,
} from "@/lib/api";
import { validateIataCode } from "@/lib/providers";
import {
  ErrorPanel,
  ImageUploader,
  RolePageHeader,
  StatusBadge,
} from "../shared";

/**
 * Airline Moderator Profile Editor (FLT-01, GEN-02, GEN-08).
 */
export function AirlineProfileView() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [airline, setAirline] = useState<MyAirlineProfile | null>(null);

  const [name, setName] = useState("");
  const [iataCode, setIataCode] = useState("");
  const [logoUrls, setLogoUrls] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const loadAirline = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await getMyAirline({ signal });
      if (signal?.aborted) return;
      setAirline(res);
      setName(res.name);
      setIataCode(res.iataCode);
      setLogoUrls(res.logoUrl ? [res.logoUrl] : []);
      setError(null);
    } catch (err) {
      if (signal?.aborted) return;
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not load airline profile.",
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadAirline(controller.signal));
    return () => controller.abort();
  }, [loadAirline]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadAirline();
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!airline) return;

    const errs: Record<string, string> = {};
    const trimmedName = name.trim();
    const code = iataCode.trim().toUpperCase();
    if (!trimmedName) errs.name = "Airline name is required.";
    const codeErr = validateIataCode(code);
    if (codeErr) errs.iataCode = codeErr;
    if (!logoUrls[0]) errs.logoUrl = "Upload an airline logo (JPG/PNG <= 5 MB).";

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const updated = await updateAirlineProfile(airline.id, {
        name: trimmedName,
        iataCode: code,
        logoUrl: logoUrls[0],
      });
      setAirline((prev) => (prev ? { ...prev, ...updated } : prev));
      toast("Airline profile updated.");
    } catch (err) {
      toast(
        err instanceof ApiError
          ? err.message
          : "Could not update airline profile.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthenticatedShell
      allowedRoles={["airline moderator"]}
      mainLabel="Airline profile"
    >
      {() => (
        <div className="role-shell">
          <RolePageHeader
            kicker="Airline Operations · Profile"
            title="Airline Profile"
            subtitle="Update your carrier name, IATA code, and official logo displayed across flight search and bookings."
            statusBadge={airline ? <StatusBadge status={airline.status} /> : null}
          />

          <div className="role-workspace">
            <div className="app-container max-w-3xl">
              {loading ? (
                <SkeletonBlock className="role-skeleton-md" />
              ) : error ? (
                <ErrorPanel message={error} onRetry={handleRetry} />
              ) : (
                <form
                  className="role-panel role-form-stack"
                  noValidate
                  onSubmit={(e) => void handleSave(e)}
                >
                  <div className="role-form-grid-2">
                    <Input
                      label="Airline name"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      error={fieldErrors.name}
                      disableNativeValidation
                    />
                    <Input
                      label="IATA / Airline code"
                      required
                      value={iataCode}
                      onChange={(e) =>
                        setIataCode(e.target.value.toUpperCase())
                      }
                      error={fieldErrors.iataCode}
                      disableNativeValidation
                    />
                  </div>

                  <ImageUploader
                    label="Airline logo"
                    hint="1 logo per airline · JPG or PNG up to 5 MB."
                    urls={logoUrls}
                    onChange={setLogoUrls}
                    maxImages={1}
                    containPreview
                    error={fieldErrors.logoUrl}
                    disabled={saving}
                  />

                  <div className="pt-2">
                    <Button
                      type="submit"
                      variant="primary"
                      status={saving ? "pending" : "idle"}
                      pendingLabel="Saving…"
                    >
                      Save profile
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </AuthenticatedShell>
  );
}
