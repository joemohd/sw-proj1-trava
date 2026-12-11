import { apiFetch, type ApiFetchOptions } from "./client";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

export interface UploadImageResponse {
  url: string;
}

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    return "Only JPG and PNG images are supported.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "Image must be 5 MB or smaller.";
  }
  return null;
}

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
