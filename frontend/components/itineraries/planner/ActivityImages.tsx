"use client";

import { useId, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui";
import {
  ACTIVITY_MAX_IMAGES,
  uploadActivityImage,
  validateImageFile,
  type ItineraryActivity,
  type ItineraryDetail,
  type ItineraryImage,
} from "@/lib/api";
import { describeApiError } from "../itinerary-helpers";

export interface ActivityImagesProps {
  activity: ItineraryActivity;
  run: (action: () => Promise<ItineraryDetail>, success: string) => Promise<ItineraryDetail>;
  onRequestRemove: (activity: ItineraryActivity, image: ItineraryImage, index: number) => void;
}

export function ActivityImages({ activity, run, onRequestRemove }: ActivityImagesProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remaining = ACTIVITY_MAX_IMAGES - activity.images.length;

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || uploading) {
      return;
    }

    const invalid = validateImageFile(file);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    setUploading(true);
    try {
      await run(() => uploadActivityImage(activity.id, file), "Photo added");
    } catch (err) {
      setError(describeApiError(err, "The photo could not be uploaded. Try again."));
    } finally {
      setUploading(false);
    }
  };

  let uploadStatus: "pending" | "idle" = "idle";
  if (uploading) {
    uploadStatus = "pending";
  }

  let hintText = `${ACTIVITY_MAX_IMAGES} of ${ACTIVITY_MAX_IMAGES} photos added`;
  if (remaining > 0) {
    hintText = `JPG or PNG, up to 5 MB · ${remaining} of ${ACTIVITY_MAX_IMAGES} left`;
  }

  return (
    <div className="grid gap-2">
      {activity.images.length > 0 && (
        <ul className="itn-thumbs" aria-label={`Photos of ${activity.name}`}>
          {activity.images.map((image, index) => (
            <li key={image.id} className="itn-thumb">
              {/* eslint-disable-next-line @next/next/no-img-element -- external Cloudinary URLs are not allowlisted in next.config.ts */}
              <img
                src={image.url}
                alt={`${activity.name}, photo ${index + 1}`}
                className="itn-thumb-img"
                loading="lazy"
                decoding="async"
              />
              <button
                type="button"
                className="itn-thumb-remove"
                aria-label={`Remove photo ${index + 1} of ${activity.name}`}
                onClick={() => onRequestRemove(activity, image, index)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="itn-form-actions">
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/jpeg,image/png"
          className="itn-file-input"
          onChange={(event) => void handleFile(event)}
          disabled={uploading || remaining <= 0}
          tabIndex={-1}
          aria-hidden="true"
        />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={uploading || remaining <= 0}
          status={uploadStatus}
          pendingLabel="Uploading…"
          aria-describedby={`${inputId}-hint`}
        >
          Add photo
        </Button>
        <span id={`${inputId}-hint`} className="itn-entry-sub">
          {hintText}
        </span>
      </div>
      {error && (
        <p className="itn-form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
