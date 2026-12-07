import { apiFetch, type ApiFetchOptions } from "./client";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB (GEN-08)
export const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

export interface UploadImageResponse {
  url: string;
}

/**
 * Validates a file against GEN-08 client-side constraints (JPG/PNG, <= 5 MB).
 * Backend enforces MIME + file signature verification as well (GEN-13).
 */
export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    return "Only JPG and PNG images are supported.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "Image must be 5 MB or smaller.";
  }
  return null;
}

/**
 * Uploads a single JPG/PNG image to the shared endpoint (GEN-08).
 */
export function uploadImage(
  file: File,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<UploadImageResponse> {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch<UploadImageResponse>("/upload/image", {
    method: "POST",
    body: formData,
    signal: options?.signal,
  });
}
