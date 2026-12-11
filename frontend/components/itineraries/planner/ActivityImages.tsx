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

/**
 * ITN-12, GEN-08: up to 5 JPG/PNG photos of at most 5 MB per activity. The
 * file is checked here first; the backend checks type, size and count again.
 */
export function ActivityImages({ activity, run, onRequestRemove }: ActivityImagesProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remaining = ACTIVITY_MAX_IMAGES - activity.images.length;

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || uploading) return;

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
          status={uploading ? "pending" : "idle"}
          pendingLabel="Uploading…"
          aria-describedby={`${inputId}-hint`}
        >
          Add photo
        </Button>
        <span id={`${inputId}-hint`} className="itn-entry-sub">
          {remaining > 0
            ? `JPG or PNG, up to 5 MB · ${remaining} of ${ACTIVITY_MAX_IMAGES} left`
            : `${ACTIVITY_MAX_IMAGES} of ${ACTIVITY_MAX_IMAGES} photos added`}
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
