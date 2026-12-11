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
  getMyAirline,
  updateAirlineProfile,
  type MyAirlineProfile,
} from "@/lib/api";
import { validateIataCode } from "@/lib/providers";
import {
  ErrorPanel,
  focusFirstInvalidField,
  ImageUploader,
  ProviderDeactivatedBanner,
  RolePageHeader,
  StatusBadge,
} from "../shared";

export function AirlineProfileView() {
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [airline, setAirline] = useState<MyAirlineProfile | null>(null);

  const [name, setName] = useState("");
  const [iataCode, setIataCode] = useState("");
  const [logoUrls, setLogoUrls] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const loadAirline = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await getMyAirline({ signal });
      if (signal?.aborted) {
        return;
      }
      setAirline(res);
      setName(res.name);
      setIataCode(res.iataCode);
      if (res.logoUrl) {
        setLogoUrls([res.logoUrl]);
      } else {
        setLogoUrls([]);
      }
      setError(null);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Could not load airline profile.");
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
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
    if (!airline) {
      return;
    }

    const errs: Record<string, string> = {};
    const trimmedName = name.trim();
    const code = iataCode.trim().toUpperCase();
    if (!trimmedName) {
      errs.name = "Airline name is required.";
    }
    const codeErr = validateIataCode(code);
    if (codeErr) {
      errs.iataCode = codeErr;
    }
    if (!logoUrls[0]) {
      errs.logoUrl = "Upload an airline logo (JPG/PNG <= 5 MB).";
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      focusFirstInvalidField(formRef.current);
      return;
    }

    setFieldErrors({});
    setSubmitError(null);
    setSaving(true);
    try {
      const updated = await updateAirlineProfile(airline.id, {
        name: trimmedName,
        iataCode: code,
        logoUrl: logoUrls[0],
      });
      setAirline((prev) => {
        if (prev) {
          return { ...prev, ...updated };
        }
        return prev;
      });
      toast("Airline profile updated");
    } catch (err) {
      let message = "Could not update airline profile.";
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
      allowedRoles={["airline moderator"]}
      mainLabel="Airline profile"
    >
      {() => {
        let statusBadge: ReactNode = null;
        let deactivatedBanner: ReactNode = null;
        if (airline) {
          statusBadge = <StatusBadge status={airline.status} />;
          if (airline.status === "deactivated") {
            deactivatedBanner = (
              <ProviderDeactivatedBanner
                provider="airline"
                providerName={airline.name}
              />
            );
          }
        }

        let saveButtonStatus: "pending" | "idle" = "idle";
        if (saving) {
          saveButtonStatus = "pending";
        }

        let workspaceContent: ReactNode;
        if (loading) {
          workspaceContent = <SkeletonBlock className="role-skeleton-md" />;
        } else if (error) {
          workspaceContent = (
            <ErrorPanel message={error} onRetry={handleRetry} />
          );
        } else {
          workspaceContent = (
            <form
              ref={formRef}
              className="role-panel role-form-stack"
              noValidate
              onSubmit={(e) => void handleSave(e)}
            >
              {submitError && (
                <div className="role-dialog-error" role="alert">
                  {submitError}
                </div>
              )}
              <div className="role-form-grid-2">
                <Input
                  label="Airline name"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError("name");
                  }}
                  error={fieldErrors.name}
                  disableNativeValidation
                />
                <Input
                  label="IATA / Airline code"
                  required
                  value={iataCode}
                  onChange={(e) => {
                    setIataCode(e.target.value.toUpperCase());
                    clearFieldError("iataCode");
                  }}
                  error={fieldErrors.iataCode}
                  disableNativeValidation
                />
              </div>

              <ImageUploader
                label="Airline logo"
                hint="1 logo per airline · JPG or PNG up to 5 MB."
                urls={logoUrls}
                onChange={(nextUrls) => {
                  setLogoUrls(nextUrls);
                  clearFieldError("logoUrl");
                }}
                maxImages={1}
                containPreview
                error={fieldErrors.logoUrl}
                disabled={saving}
              />

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  status={saveButtonStatus}
                  pendingLabel="Saving…"
                >
                  Save profile
                </Button>
              </div>
            </form>
          );
        }

        return (
          <div className="role-shell">
            <RolePageHeader
              kicker="Airline Operations · Profile"
              title="Airline Profile"
              subtitle="Update your carrier name, IATA code, and official logo displayed across flight search and bookings."
              statusBadge={statusBadge}
              banner={deactivatedBanner}
            />

            <div className="role-workspace">
              <div className="app-container max-w-3xl">
                {workspaceContent}
              </div>
            </div>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
