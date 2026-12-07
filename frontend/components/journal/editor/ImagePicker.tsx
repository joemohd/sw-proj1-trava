"use client";

import { useId, useState, type ChangeEvent } from "react";
import { FieldError, FormField, Spinner, useToast } from "@/components/ui";
import {
  ApiError,
  deletePostImage,
  uploadPostImage,
  type PostImage,
} from "@/lib/api";
import {
  POST_IMAGE_MAX_BYTES,
  POST_IMAGE_TYPES,
  POST_MAX_IMAGES,
} from "@/lib/api/journal";
import { cn } from "@/lib/cn";
import { expirePostCache } from "../expire-cache";

export interface StagedImage {
  id: string;
  file: File;
  previewUrl: string;
}

interface PendingUpload {
  id: string;
  name: string;
  previewUrl: string;
}

interface BaseImagePickerProps {
  disabled?: boolean;
}

export type ImagePickerProps = BaseImagePickerProps &
  (
    | {
        mode: "create";
        stagedImages: StagedImage[];
        onStageFiles: (files: File[]) => void;
        onRemoveStaged: (stagedId: string) => void;
      }
    | {
        mode: "edit";
        postId: string;
        images: PostImage[];
        onImagesChange: (nextImages: PostImage[]) => void;
      }
  );

const ALLOWED_TYPES: ReadonlySet<string> = new Set(POST_IMAGE_TYPES);

/**
 * Photo picker for journal posts (BLG-10, GEN-08).
 * Pre-validates JPG/PNG type, 5 MB limit, and 5-image cap client-side, while
 * surfacing any server-side validation errors (GEN-13).
 */
export function ImagePicker(props: ImagePickerProps) {
  const { disabled = false } = props;
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const { toast } = useToast();

  const [inlineErrors, setInlineErrors] = useState<string[]>([]);
  const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([]);
  const [deletingIds, setDeletingIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const currentCount =
    props.mode === "create"
      ? props.stagedImages.length
      : props.images.length + pendingUploads.length;

  const atCap = currentCount >= POST_MAX_IMAGES;
  const pickerDisabled = disabled || atCap;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    const selected = Array.from(fileList);
    // Reset input so choosing the same file again triggers onChange
    event.target.value = "";

    const errors: string[] = [];
    const accepted: File[] = [];
    let remainingSlots = POST_MAX_IMAGES - currentCount;

    for (const file of selected) {
      if (!ALLOWED_TYPES.has(file.type)) {
        errors.push(`${file.name}: Only JPG and PNG images are allowed.`);
        continue;
      }
      if (file.size > POST_IMAGE_MAX_BYTES) {
        errors.push(`${file.name}: Exceeds the 5 MB file size limit.`);
        continue;
      }
      if (remainingSlots <= 0) {
        errors.push(
          `${file.name}: You can attach up to ${POST_MAX_IMAGES} images per post.`,
        );
        continue;
      }
      accepted.push(file);
      remainingSlots -= 1;
    }

    setInlineErrors(errors);
    if (accepted.length === 0) return;

    if (props.mode === "create") {
      props.onStageFiles(accepted);
      return;
    }

    // Edit mode: upload each valid file immediately (BLG-10)
    const uploadErrors = [...errors];
    for (const file of accepted) {
      const pendingId = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const previewUrl = URL.createObjectURL(file);

      setPendingUploads((prev) => [
        ...prev,
        { id: pendingId, name: file.name, previewUrl },
      ]);

      try {
        const updated = await uploadPostImage(props.postId, file);
        expirePostCache(props.postId);
        props.onImagesChange(updated.images);
      } catch (err: unknown) {
        const msg =
          err instanceof ApiError
            ? err.messages[0]
            : "Could not upload this image.";
        uploadErrors.push(`${file.name}: ${msg}`);
        toast(`Could not upload ${file.name}: ${msg}`);
      } finally {
        URL.revokeObjectURL(previewUrl);
        setPendingUploads((prev) => prev.filter((item) => item.id !== pendingId));
      }
    }

    setInlineErrors(uploadErrors);
  };

  const handleDeleteExisting = async (image: PostImage) => {
    if (props.mode !== "edit" || disabled || deletingIds.has(image.id)) return;

    setDeletingIds((prev) => new Set(prev).add(image.id));
    setInlineErrors([]);
    try {
      const updated = await deletePostImage(props.postId, image.id);
      expirePostCache(props.postId);
      props.onImagesChange(updated.images);
      toast("Image removed");
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError
          ? err.messages[0]
          : "Could not remove this image.";
      setInlineErrors([msg]);
      toast(msg);
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(image.id);
        return next;
      });
    }
  };

  const hint = atCap
    ? `Maximum of ${POST_MAX_IMAGES} images reached.`
    : `JPG or PNG, up to 5 MB each. Up to ${POST_MAX_IMAGES} photos.`;

  return (
    <FormField
      label="Photos"
      htmlFor={inputId}
      hint={hint}
      hintId={hintId}
      counter={{ current: currentCount, max: POST_MAX_IMAGES }}
    >
      <div className="je-image-section">
        <label
          htmlFor={inputId}
          className={cn(
            "je-upload-trigger",
            pickerDisabled && "is-disabled",
          )}
        >
          <input
            id={inputId}
            type="file"
            className="je-file-input"
            accept="image/jpeg,image/png"
            multiple
            disabled={pickerDisabled}
            aria-describedby={
              cn(hintId, inlineErrors.length > 0 ? errorId : undefined) ||
              undefined
            }
            onChange={(e) => void handleFileChange(e)}
          />
          <span className="je-upload-label">
            {atCap ? "Photo limit reached" : "Choose photos to attach"}
          </span>
          <span className="je-upload-sub">
            {props.mode === "create"
              ? "Uploaded automatically when you save or publish"
              : "Uploaded immediately to this post"}
          </span>
        </label>

        {props.mode === "create" && props.stagedImages.length > 0 && (
          <ul className="je-thumb-grid" aria-label="Staged post photos">
            {props.stagedImages.map((item) => (
              <li key={item.id} className="je-thumb-item">
                {/* eslint-disable-next-line @next/next/no-img-element -- Local blob preview URL before upload */}
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="je-thumb-img"
                />
                <button
                  type="button"
                  className="je-thumb-remove"
                  disabled={disabled}
                  aria-label={`Remove image ${item.file.name}`}
                  onClick={() => props.onRemoveStaged(item.id)}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}

        {props.mode === "edit" &&
          (props.images.length > 0 || pendingUploads.length > 0) && (
            <ul className="je-thumb-grid" aria-label="Attached post photos">
              {props.images.map((image, index) => {
                const isDeleting = deletingIds.has(image.id);
                return (
                  <li
                    key={image.id}
                    className={cn("je-thumb-item", isDeleting && "is-pending")}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- Uploaded image hosted by backend/Cloudinary outside next/image remotePatterns */}
                    <img
                      src={image.url}
                      alt={`Post photo ${index + 1}`}
                      className="je-thumb-img"
                    />
                    {isDeleting ? (
                      <div className="je-thumb-overlay" aria-live="polite">
                        <Spinner />
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="je-thumb-remove"
                        disabled={disabled}
                        aria-label={`Remove photo ${index + 1}`}
                        onClick={() => void handleDeleteExisting(image)}
                      >
                        ✕
                      </button>
                    )}
                  </li>
                );
              })}

              {pendingUploads.map((pending) => (
                <li key={pending.id} className="je-thumb-item is-pending">
                  {/* eslint-disable-next-line @next/next/no-img-element -- Local blob preview URL while upload is in flight */}
                  <img
                    src={pending.previewUrl}
                    alt={`Uploading ${pending.name}`}
                    className="je-thumb-img"
                  />
                  <div className="je-thumb-overlay" aria-live="polite">
                    <Spinner />
                  </div>
                </li>
              ))}
            </ul>
          )}

        {inlineErrors.length > 0 && (
          <div id={errorId} className="grid gap-1">
            {inlineErrors.map((msg, idx) => (
              <FieldError key={`${idx}-${msg}`} message={msg} />
            ))}
          </div>
        )}
      </div>
    </FormField>
  );
}
