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
import {
  PhotoLightbox,
  usePhotoLightbox,
  type LightboxImage,
} from "../PhotoLightbox";

export interface ActivityImagesProps {
  activity: ItineraryActivity;
  run: (action: () => Promise<ItineraryDetail>, success: string) => Promise<ItineraryDetail>;
  onRequestRemove: (activity: ItineraryActivity, image: ItineraryImage, index: number) => void;
}

export function ActivityImages({ activity, run, onRequestRemove }: ActivityImagesProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const lightbox = usePhotoLightbox();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remaining = ACTIVITY_MAX_IMAGES - activity.images.length;

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (selected.length === 0 || uploading || remaining <= 0) {
      return;
    }

    const validFiles: File[] = [];
    const batchErrors: string[] = [];

    for (const file of selected) {
      const invalid = validateImageFile(file);
      if (invalid) {
        if (selected.length === 1) {
          batchErrors.push(invalid);
        } else {
          batchErrors.push(`${file.name}: ${invalid}`);
        }
      } else {
        validFiles.push(file);
      }
    }

    const toUpload = validFiles.slice(0, remaining);
    const skippedCount = validFiles.length - toUpload.length;
    if (skippedCount > 0) {
      let slotUnit = "photos";
      if (remaining === 1) {
        slotUnit = "photo";
      }
      let skippedUnit = "photos";
      if (skippedCount === 1) {
        skippedUnit = "photo";
      }
      batchErrors.push(
        `Only ${remaining} more ${slotUnit} can be added (${skippedCount} ${skippedUnit} skipped).`,
      );
    }

    if (toUpload.length === 0) {
      setError(batchErrors.join(" "));
      return;
    }

    setError(null);
    setUploading(true);
    let latestDetail: ItineraryDetail | null = null;
    let uploadedCount = 0;

    try {
      for (const file of toUpload) {
        try {
          latestDetail = await uploadActivityImage(activity.id, file);
          uploadedCount += 1;
        } catch (err) {
          const reason = describeApiError(err, "The photo could not be uploaded. Try again.");
          if (toUpload.length === 1) {
            batchErrors.push(reason);
          } else {
            batchErrors.push(`${file.name}: ${reason}`);
          }
        }
      }

      if (latestDetail !== null) {
        const finalDetail = latestDetail;
        let successMessage = "Photo added";
        if (uploadedCount > 1) {
          successMessage = `${uploadedCount} photos added`;
        }
        await run(() => Promise.resolve(finalDetail), successMessage);
      }

      if (batchErrors.length > 0) {
        setError(batchErrors.join(" "));
      }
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

  const lightboxImages: LightboxImage[] = activity.images.map((image, index) => ({
    id: image.id,
    url: image.url,
    alt: `${activity.name}, photo ${index + 1}`,
  }));

  return (
    <div className="grid gap-2">
      {activity.images.length > 0 && (
        <ul className="itn-thumbs" aria-label={`Photos of ${activity.name}`}>
          {activity.images.map((image, index) => (
            <li key={image.id} className="itn-thumb">
              <button
                type="button"
                className="itn-thumb-btn"
                onClick={(event) => lightbox.openAt(index, event.currentTarget)}
                aria-label={`View photo ${index + 1} of ${activity.images.length} for ${activity.name} full size`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- external Cloudinary URLs are not allowlisted in next.config.ts */}
                <img
                  src={image.url}
                  alt={`${activity.name}, photo ${index + 1}`}
                  className="itn-thumb-img"
                  loading="lazy"
                  decoding="async"
                />
              </button>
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
          multiple
          className="itn-file-input"
          onChange={(event) => void handleFiles(event)}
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

      <PhotoLightbox
        images={lightboxImages}
        activeIndex={lightbox.activeIndex}
        onClose={lightbox.close}
        onSelectIndex={lightbox.setActiveIndex}
        title={activity.name}
      />
    </div>
  );
}
