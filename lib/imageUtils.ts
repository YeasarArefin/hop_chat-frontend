/**
 * Client-side image utilities for peer-to-peer image transfer.
 * Images are compressed with the Canvas API then sent as base64 data-URLs
 * over the existing Socket.IO connection — no file storage involved.
 */

export const MAX_ORIGINAL_MB = 15;      // reject originals larger than this
export const MAX_DIMENSION   = 1400;    // longest edge after resize
export const JPEG_QUALITY    = 0.78;    // good quality / size balance

/** Returns an error string if the file is invalid, null if it's fine. */
export function validateImageFile(file: File): string | null {
  if (!file.type.startsWith("image/")) {
    return "Only image files are supported (JPEG, PNG, GIF, WebP…).";
  }
  if (file.size > MAX_ORIGINAL_MB * 1024 * 1024) {
    return `Image must be smaller than ${MAX_ORIGINAL_MB} MB.`;
  }
  return null;
}

/**
 * Resize + compress an image file using the Canvas API.
 * Returns a base64 data-URL ready to put in an <img src>.
 *
 * - Dimensions are capped at MAX_DIMENSION on the longest edge.
 * - PNG transparency is preserved; everything else is JPEG.
 * - GIF / WebP are rasterised to a single frame (first frame for animated GIFs).
 */
export function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { naturalWidth: w, naturalHeight: h } = img;

      // Scale down proportionally if needed
      if (w > MAX_DIMENSION || h > MAX_DIMENSION) {
        const ratio = Math.min(MAX_DIMENSION / w, MAX_DIMENSION / h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }

      const canvas = document.createElement("canvas");
      canvas.width  = w;
      canvas.height = h;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas 2D context is unavailable in this browser."));
        return;
      }

      // White background for JPEG (avoids black fill for originally transparent PNGs
      // that the user converts to JPEG)
      if (file.type !== "image/png") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
      }

      ctx.drawImage(img, 0, 0, w, h);

      // Keep PNG for transparency, use JPEG for everything else
      const outType    = file.type === "image/png" ? "image/png" : "image/jpeg";
      const outQuality = outType === "image/jpeg" ? JPEG_QUALITY : undefined;

      resolve(canvas.toDataURL(outType, outQuality));
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Failed to decode the image file."));
    };

    img.src = objectUrl;
  });
}

/** Human-readable size label for the compressed base64 string. */
export function base64SizeLabel(dataUrl: string): string {
  // base64 overhead is ~4/3 of raw bytes
  const bytes = Math.round((dataUrl.length * 3) / 4);
  if (bytes < 1024)       return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
