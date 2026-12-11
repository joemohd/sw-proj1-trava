"use client";

import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Button,
  Dialog,
  Input,
  Textarea,
  useToast,
} from "@/components/ui";
import {
  ApiError,
  createHotel,
  type AdminAccount,
  type CityOption,
  type CountryOption,
} from "@/lib/api";
import { parseAmenitiesInput, STAR_CLASS_OPTIONS } from "@/lib/providers";
import {
  DropdownSelect,
  focusFirstInvalidField,
  ImageUploader,
} from "../shared";

export interface CreateHotelDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  countries: CountryOption[];
  cities: CityOption[];
  moderators: AdminAccount[];
  onCreated: () => void;
}

export function CreateHotelDrawer({
  open,
  onOpenChange,
  countries,
  cities,
  moderators,
  onCreated,
}: CreateHotelDrawerProps) {
  const { toast } = useToast();
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [countryId, setCountryId] = useState("");
  const [cityId, setCityId] = useState("");
  const [description, setDescription] = useState("");
  const [starClass, setStarClass] = useState("4");
  const [amenities, setAmenities] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [moderatorId, setModeratorId] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const filteredCities = useMemo(() => {
    if (!countryId) {
      return cities;
    }
    return cities.filter((c) => c.countryId === countryId);
  }, [cities, countryId]);

  const resetForm = () => {
    setName("");
    setAddress("");
    setCountryId("");
    setCityId("");
    setDescription("");
    setStarClass("4");
    setAmenities("");
    setImageUrls([]);
    setModeratorId("");
    setErrors({});
    setSubmitError(null);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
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
    if (!moderatorId) {
      errs.moderatorId = "Select an unassigned hotel moderator.";
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      focusFirstInvalidField(formRef.current);
      return;
    }

    const amenitiesList = parseAmenitiesInput(amenities);

    setErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      const payload: Parameters<typeof createHotel>[0] = {
        name: name.trim(),
        address: address.trim(),
        countryId,
        cityId,
        moderatorId,
        starClass: stars,
      };
      if (description.trim()) {
        payload.description = description.trim();
      }
      if (imageUrls.length > 0) {
        payload.imageUrls = imageUrls;
      }
      if (amenitiesList.length > 0) {
        payload.amenities = amenitiesList;
      }
      await createHotel(payload);
      toast(`Hotel ${name.trim()} created`);
      handleOpenChange(false);
      onCreated();
    } catch (err) {
      let message = "Could not create hotel.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  let submitStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitStatus = "pending";
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      variant="drawer"
      label="New Hotel"
      title="Create Hotel Profile"
      lightDismiss={!submitting}
      dismissDisabled={submitting}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            status={submitStatus}
            pendingLabel="Creating…"
          >
            Create hotel
          </Button>
        </>
      }
    >
      <form
        id={formId}
        ref={formRef}
        className="role-form-stack"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
      >
        {submitError && (
          <div className="role-dialog-error" role="alert">
            {submitError}
          </div>
        )}
        <Input
          label="Hotel name"
          required
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            clearFieldError("name");
          }}
          error={errors.name}
          disableNativeValidation
        />
        <Input
          label="Street address"
          required
          value={address}
          onChange={(e) => {
            setAddress(e.target.value);
            clearFieldError("address");
          }}
          error={errors.address}
          disableNativeValidation
        />
        <div className="role-form-grid-2">
          <DropdownSelect
            label="Country"
            placeholder="Select country"
            value={countryId}
            options={countries.map((c) => ({ value: c.id, label: c.name }))}
            onChange={(val) => {
              setCountryId(val);
              setCityId("");
              clearFieldError("countryId");
              clearFieldError("cityId");
            }}
            error={errors.countryId}
          />
          <DropdownSelect
            label="City"
            placeholder="Select city"
            value={cityId}
            options={filteredCities.map((c) => ({ value: c.id, label: c.name }))}
            onChange={(val) => {
              setCityId(val);
              clearFieldError("cityId");
            }}
            error={errors.cityId}
          />
        </div>
        <div className="role-form-grid-2">
          <DropdownSelect
            label="Star class"
            value={starClass}
            options={STAR_CLASS_OPTIONS}
            onChange={(val) => {
              setStarClass(val);
              clearFieldError("starClass");
            }}
            error={errors.starClass}
          />
          <DropdownSelect
            label="Assigned hotel moderator"
            placeholder="Select unassigned moderator"
            value={moderatorId}
            options={moderators.map((m) => ({
              value: m.id,
              label: `${m.fullName} (${m.emailAddress})`,
            }))}
            onChange={(val) => {
              setModeratorId(val);
              clearFieldError("moderatorId");
            }}
            error={errors.moderatorId}
            hint="Only unassigned hotel moderators are listed. Create one in Accounts if needed."
          />
        </div>
        <Textarea
          label="Description"
          rows={3}
          maxLength={2000}
          showCounter
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <Input
          label="Amenities (comma-separated)"
          placeholder="Pool, Wi-Fi, Spa, Airport Shuttle"
          value={amenities}
          onChange={(e) => setAmenities(e.target.value)}
        />
        <ImageUploader
          label="Hotel photos"
          hint="Up to 5 photos · JPG or PNG up to 5 MB each."
          urls={imageUrls}
          onChange={setImageUrls}
          maxImages={5}
          disabled={submitting}
        />
      </form>
    </Dialog>
  );
}
