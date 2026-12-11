"use client";

import "@/styles/role-workspace.css";
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  Input,
  SkeletonBlock,
  Textarea,
  useToast,
} from "@/components/ui";
import {
  ApiError,
  getCountries,
  getMyHotel,
  listReferenceCities,
  updateHotelProfile,
  type CityOption,
  type CountryOption,
  type MyHotelProfile,
} from "@/lib/api";
import { parseAmenitiesInput, STAR_CLASS_OPTIONS } from "@/lib/providers";
import {
  DropdownSelect,
  ErrorPanel,
  focusFirstInvalidField,
  ImageUploader,
  ProviderDeactivatedBanner,
  RolePageHeader,
  StatusBadge,
} from "../shared";

export function HotelProfileView() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hotel, setHotel] = useState<MyHotelProfile | null>(null);
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [cities, setCities] = useState<CityOption[]>([]);

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [countryId, setCountryId] = useState("");
  const [cityId, setCityId] = useState("");
  const [description, setDescription] = useState("");
  const [starClass, setStarClass] = useState("4");
  const [amenities, setAmenities] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadProfile = useCallback(async (signal?: AbortSignal) => {
    try {
      const [myHotel, countriesRes, citiesRes] = await Promise.all([
        getMyHotel({ signal }),
        getCountries({ signal }),
        listReferenceCities(undefined, { signal }),
      ]);
      if (signal?.aborted) {
        return;
      }
      setHotel(myHotel);
      setError(null);
      setCountries(countriesRes);
      setCities(citiesRes);

      setName(myHotel.name);
      setAddress(myHotel.address);
      setCountryId(myHotel.countryId);
      setCityId(myHotel.cityId);
      setDescription(myHotel.description ?? "");
      setStarClass(String(myHotel.starClass));
      setAmenities((myHotel.amenities ?? []).join(", "));
      setImageUrls(myHotel.imageUrls ?? []);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      let message = "Could not load hotel profile.";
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
    void Promise.resolve().then(() => loadProfile(controller.signal));
    return () => controller.abort();
  }, [loadProfile]);

  const filteredCities = useMemo(() => {
    if (!countryId) {
      return cities;
    }
    return cities.filter((c) => c.countryId === countryId);
  }, [cities, countryId]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadProfile();
  };

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!hotel) {
      return;
    }

    const errs: Record<string, string> = {};
    const stars = Number(starClass);
    if (!name.trim()) {
      errs.name = "Hotel name is required.";
    }
    if (!address.trim()) {
      errs.address = "Street address is required.";
    }
    if (!countryId) {
      errs.countryId = "Select a country.";
    }
    if (!cityId) {
      errs.cityId = "Select a city.";
    }
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
      errs.starClass = "Star class must be between 1 and 5.";
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      focusFirstInvalidField(e.currentTarget);
      return;
    }

    const amenitiesList = parseAmenitiesInput(amenities);

    setFieldErrors({});
    setSubmitError(null);
    setSaving(true);
    try {
      await updateHotelProfile(hotel.id, {
        name: name.trim(),
        address: address.trim(),
        countryId,
        cityId,
        description: description.trim(),
        starClass: stars,
        amenities: amenitiesList,
        imageUrls,
      });
      toast("Hotel profile updated");
    } catch (err) {
      let message = "Could not update hotel profile.";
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
      mainLabel="Hotel profile"
    >
      {() => {
        let statusBadge: ReactNode = null;
        let deactivatedBanner: ReactNode = null;
        if (hotel) {
          statusBadge = <StatusBadge status={hotel.status} />;
          if (hotel.status === "deactivated") {
            deactivatedBanner = (
              <ProviderDeactivatedBanner
                provider="hotel"
                providerName={hotel.name}
              />
            );
          }
        }

        let saveButtonStatus: "pending" | "idle" = "idle";
        if (saving) {
          saveButtonStatus = "pending";
        }

        let bodyContent: ReactNode;
        if (loading) {
          bodyContent = <SkeletonBlock className="role-skeleton-lg" />;
        } else if (error) {
          bodyContent = <ErrorPanel message={error} onRetry={handleRetry} />;
        } else {
          bodyContent = (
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
              <div className="role-form-grid-2">
                <Input
                  label="Hotel name"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setFieldErrors((previous) => ({ ...previous, name: "" }));
                  }}
                  error={fieldErrors.name}
                  disableNativeValidation
                />
                <DropdownSelect
                  label="Star class"
                  value={starClass}
                  options={STAR_CLASS_OPTIONS}
                  onChange={(value) => {
                    setStarClass(value);
                    setFieldErrors((previous) => ({ ...previous, starClass: "" }));
                  }}
                  error={fieldErrors.starClass}
                />
              </div>

              <Input
                label="Street address"
                required
                value={address}
                onChange={(e) => {
                    setAddress(e.target.value);
                    setFieldErrors((previous) => ({ ...previous, address: "" }));
                  }}
                error={fieldErrors.address}
                disableNativeValidation
              />

              <div className="role-form-grid-2">
                <DropdownSelect
                  label="Country"
                  placeholder="Select country"
                  value={countryId}
                  options={countries.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                  onChange={(val) => {
                    setCountryId(val);
                    setCityId("");
                    setFieldErrors((previous) => ({ ...previous, countryId: "", cityId: "" }));
                  }}
                  error={fieldErrors.countryId}
                />
                <DropdownSelect
                  label="City"
                  placeholder="Select city"
                  value={cityId}
                  options={filteredCities.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                  onChange={(value) => {
                    setCityId(value);
                    setFieldErrors((previous) => ({ ...previous, cityId: "" }));
                  }}
                  error={fieldErrors.cityId}
                />
              </div>

              <Textarea
                label="Description"
                rows={4}
                maxLength={2000}
                showCounter
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              <Input
                label="Amenities (comma-separated)"
                placeholder="Pool, Wi-Fi, Spa, Breakfast"
                value={amenities}
                onChange={(e) => setAmenities(e.target.value)}
              />

              <ImageUploader
                label="Hotel photos"
                hint="Up to 5 photos · JPG or PNG up to 5 MB each."
                urls={imageUrls}
                onChange={setImageUrls}
                maxImages={5}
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
              kicker="Hotel Operations · Profile"
              title="Hotel Profile"
              subtitle="Edit your property details, location, amenities, and up to 5 gallery photos."
              statusBadge={statusBadge}
              banner={deactivatedBanner}
            />

            <div className="role-workspace">
              <div className="app-container max-w-3xl">{bodyContent}</div>
            </div>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
