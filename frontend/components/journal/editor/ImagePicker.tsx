"use client";

import {
  useId,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from "react";
import { ConfirmActionDialog } from "@/components/dashboard/shared/ConfirmActionDialog";
import { FieldError, FormField, Spinner, useToast } from "@/components/ui";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ApiError,
  deletePostImage,
  MAX_IMAGE_BYTES,
  POST_MAX_IMAGES,
  uploadPostImage,
  validateImageFile,
  type PostImage,
} from "@/lib/api";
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

export interface CreateImagePickerProps extends BaseImagePickerProps {
  mode: "create";
  stagedImages: StagedImage[];
  onStageFiles: (files: File[]) => void;
  onRemoveStaged: (stagedId: string) => void;
}

export interface EditImagePickerProps extends BaseImagePickerProps {
  mode: "edit";
  postId: string;
  images: PostImage[];
  onImagesChange: (nextImages: PostImage[]) => void;
}

export type ImagePickerProps = CreateImagePickerProps | EditImagePickerProps;

const ACCEPT_IMAGE_TYPES = Array.from(ALLOWED_IMAGE_MIME_TYPES).join(",");
const MAX_IMAGE_MB = Math.round(MAX_IMAGE_BYTES / (1024 * 1024));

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
  const [confirmDeleteImage, setConfirmDeleteImage] = useState<PostImage | null>(null);
  const [dragOver, setDragOver] = useState(false);

  let currentCount: number;
  if (props.mode === "create") {
    currentCount = props.stagedImages.length;
  } else {
    currentCount = props.images.length + pendingUploads.length;
  }

  const atCap = currentCount >= POST_MAX_IMAGES;
  const pickerDisabled = disabled || atCap;

  const processFiles = async (selected: File[]) => {
    if (selected.length === 0) {
      return;
    }

    const errors: string[] = [];
    const accepted: File[] = [];
    let remainingSlots = POST_MAX_IMAGES - currentCount;

    for (const file of selected) {
      const validationError = validateImageFile(file);
      if (validationError) {
        errors.push(`${file.name}: ${validationError}`);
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
    if (accepted.length === 0) {
      return;
    }

    if (props.mode === "create") {
      props.onStageFiles(accepted);
      return;
    }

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
        let msg: string;
        if (err instanceof ApiError) {
          msg = err.messages[0];
        } else {
          msg = "Could not upload this image.";
        }
        uploadErrors.push(`${file.name}: ${msg}`);
        toast(`Could not upload ${file.name}: ${msg}`);
      } finally {
        URL.revokeObjectURL(previewUrl);
        setPendingUploads((prev) => prev.filter((item) => item.id !== pendingId));
      }
    }

    setInlineErrors(uploadErrors);
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) {
      return;
    }

    const selected = Array.from(fileList);
    event.target.value = "";
    await processFiles(selected);
  };

  const handleDragOver = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    if (pickerDisabled) {
      return;
    }
    event.dataTransfer.dropEffect = "copy";
    if (!dragOver) {
      setDragOver(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLLabelElement>) => {
    const related = event.relatedTarget;
    if (related instanceof Node && event.currentTarget.contains(related)) {
      return;
    }
    setDragOver(false);
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (pickerDisabled) {
      return;
    }
    const dropped = Array.from(event.dataTransfer.files);
    if (dropped.length > 0) {
      void processFiles(dropped);
    }
  };

  const handleDeleteExisting = async (image: PostImage) => {
    if (props.mode !== "edit" || disabled || deletingIds.has(image.id)) {
      return;
    }

    setDeletingIds((prev) => new Set(prev).add(image.id));
    setInlineErrors([]);
    try {
      const updated = await deletePostImage(props.postId, image.id);
      expirePostCache(props.postId);
      props.onImagesChange(updated.images);
      toast("Image removed");
    } catch (err: unknown) {
      let msg: string;
      if (err instanceof ApiError) {
        msg = err.messages[0];
      } else {
        msg = "Could not remove this image.";
      }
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

  let hint: string;
  if (atCap) {
    hint = `Maximum of ${POST_MAX_IMAGES} images reached.`;
  } else {
    hint = `JPG or PNG, up to ${MAX_IMAGE_MB} MB each. Up to ${POST_MAX_IMAGES} photos.`;
  }

  let errorDescribedById: string | undefined;
  if (inlineErrors.length > 0) {
    errorDescribedById = errorId;
  }

  let uploadLabel: string;
  if (atCap) {
    uploadLabel = "Photo limit reached";
  } else if (dragOver) {
    uploadLabel = "Drop photos to attach";
  } else {
    uploadLabel = "Choose or drop photos to attach";
  }

  let uploadSub: string;
  if (props.mode === "create") {
    uploadSub = "Uploaded automatically when you save or publish";
  } else {
    uploadSub = "Uploaded immediately to this post";
  }

  return (
    <FormField
      label="Photos"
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
            dragOver && !pickerDisabled && "is-drag-over",
          )}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <input
            id={inputId}
            type="file"
            className="visually-hidden"
            accept={ACCEPT_IMAGE_TYPES}
            multiple
            disabled={pickerDisabled}
            aria-describedby={cn(hintId, errorDescribedById) || undefined}
            onChange={(e) => void handleFileChange(e)}
          />
          <span className="je-upload-label">
            {uploadLabel}
          </span>
          <span className="je-upload-sub">
            {uploadSub}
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
                let actionContent: ReactNode;
                if (isDeleting) {
                  actionContent = (
                    <div className="je-thumb-overlay" aria-live="polite">
                      <Spinner />
                    </div>
                  );
                } else {
                  actionContent = (
                    <button
                      type="button"
                      className="je-thumb-remove"
                      disabled={disabled}
                      aria-label={`Remove photo ${index + 1}`}
                      onClick={() => setConfirmDeleteImage(image)}
                    >
                      ✕
                    </button>
                  );
                }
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
                    {actionContent}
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

      <ConfirmActionDialog
        open={confirmDeleteImage !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmDeleteImage(null);
          }
        }}
        label="Remove Photo"
        title="Remove this photo from the post?"
        description="This permanently deletes the photo from the post and cannot be undone."
        confirmLabel="Remove photo"
        destructive
        onConfirm={async () => {
          if (confirmDeleteImage) {
            await handleDeleteExisting(confirmDeleteImage);
            setConfirmDeleteImage(null);
          }
        }}
      />
    </FormField>
  );
}
