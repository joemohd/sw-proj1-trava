"use client";

import { useId, useRef, useState, type ChangeEvent } from "react";
import { Button, FieldError } from "@/components/ui";
import { ApiError, uploadImage, validateImageFile } from "@/lib/api";

export interface ImageUploaderProps {
  label: string;
  hint?: string;
  urls: string[];
  onChange: (nextUrls: string[]) => void;
  maxImages?: number;
  containPreview?: boolean;
  error?: string;
  disabled?: boolean;
}

export function ImageUploader({
  label,
  hint,
  urls,
  onChange,
  maxImages = 1,
  containPreview = false,
  error,
  disabled = false,
}: ImageUploaderProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | undefined>(undefined);

  const canUploadMore = urls.length < maxImages;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    const validationError = validateImageFile(file);
    if (validationError) {
      setLocalError(validationError);
      return;
    }

    if (!canUploadMore && maxImages > 1) {
      setLocalError(`You can attach up to ${maxImages} images.`);
      return;
    }

    setLocalError(undefined);
    setUploading(true);
    try {
      const { url } = await uploadImage(file);
      if (maxImages === 1) {
        onChange([url]);
      } else {
        onChange([...urls, url]);
      }
    } catch (err) {
      let uploadError = "Could not upload image. Please try again.";
      if (err instanceof ApiError) {
        uploadError = err.message;
      }
      setLocalError(uploadError);
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = (index: number) => {
    onChange(urls.filter((_, i) => i !== index));
    setLocalError(undefined);
  };

  const activeError = localError ?? error;

  let ariaInvalid: "true" | undefined;
  if (activeError) {
    ariaInvalid = "true";
  }

  let dataContain: "true" | undefined;
  if (containPreview) {
    dataContain = "true";
  }

  let uploadStatus: "pending" | "idle" = "idle";
  if (uploading) {
    uploadStatus = "pending";
  }

  let uploadButtonLabel = "Upload image";
  if (maxImages === 1 && urls.length > 0) {
    uploadButtonLabel = "Replace image";
  }

  return (
    <div className="field">
      <div className="field-label-row">
        <label className="field-label" htmlFor={inputId}>
          {label}
        </label>
        <span className="char-counter tabular-val">
          {urls.length} / {maxImages}
        </span>
      </div>
      {hint && <span className="field-hint">{hint}</span>}

      {urls.length > 0 && (
        <div className="uploader-grid mt-2">
          {urls.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="uploader-thumb"
              data-contain={dataContain}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`${label} ${idx + 1}`} loading="lazy" />
              <button
                type="button"
                className="uploader-remove"
                aria-label={`Remove image ${idx + 1}`}
                disabled={disabled || uploading}
                onClick={() => handleRemove(idx)}
              >
                <span className="uploader-remove-glyph" aria-hidden="true">
                  ✕
                </span>
              </button>
            </div>
          ))}
        </div>
      )}

      {(canUploadMore || maxImages === 1) && (
        <div className="uploader-dropzone mt-2">
          <span className="text-xs text-text-secondary">
            JPG or PNG up to 5 MB
          </span>
          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            accept="image/jpeg,image/png"
            className="sr-only"
            disabled={disabled || uploading}
            onChange={(e) => void handleFileChange(e)}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            status={uploadStatus}
            pendingLabel="Uploading…"
            disabled={disabled}
            aria-invalid={ariaInvalid}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploadButtonLabel}
          </Button>
        </div>
      )}

      <FieldError message={activeError} />
    </div>
  );
}
