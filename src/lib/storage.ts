export const ALLOWED_DOC_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export const MAX_DOC_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ValidatedUpload {
  ok: boolean;
  error?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
}

/**
 * Validates KYC / onboarding document files on the client before upload.
 * Production backend storage adapter should persist bytes to S3 / Cloudflare R2 / GCS
 * using signed pre-authorized URLs and record the immutable object key.
 */
export function validateDocumentFile(file: File): ValidatedUpload {
  if (!ALLOWED_DOC_MIME_TYPES.has(file.type)) {
    return {
      ok: false,
      error: `"${file.name}" must be a PDF, PNG, JPG, or WEBP file.`,
    };
  }
  if (file.size > MAX_DOC_SIZE_BYTES) {
    return {
      ok: false,
      error: `"${file.name}" exceeds the 5 MB file size limit.`,
    };
  }
  return {
    ok: true,
    fileName: file.name.replace(/[^\w.\-() ]/g, "_").slice(0, 120),
    mimeType: file.type,
    sizeBytes: file.size,
  };
}
