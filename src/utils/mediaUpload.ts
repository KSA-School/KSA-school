const CLOUD_NAME = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME ?? '').trim();
const UPLOAD_PRESET = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET ?? '').trim();

const ALLOWED_IMAGE_MIME_PREFIX = 'data:image/';
const ALLOWED_AUDIO_MIME_PREFIX = 'data:audio/';
const MAX_SAFE_URL_LENGTH = 2048;

export function isCloudinaryConfigured(): boolean {
  return CLOUD_NAME.length > 0 && UPLOAD_PRESET.length > 0;
}

function optimizeCloudinaryImageUrl(rawUrl: string): string {
  const marker = '/upload/';
  if (!rawUrl.includes(marker) || rawUrl.includes('/upload/f_auto,q_auto/')) {
    return rawUrl;
  }
  return rawUrl.replace(marker, '/upload/f_auto,q_auto/');
}

function validateSecureUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('https://') &&
    trimmed.length > 'https://'.length &&
    trimmed.length <= MAX_SAFE_URL_LENGTH
  ) {
    return trimmed;
  }
  return null;
}

async function uploadToCloudinary(
  dataUrl: string,
  resourceType: 'image' | 'video',
  folder: string
): Promise<string> {
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUD_NAME)}/${resourceType}/upload`;
  const formData = new FormData();
  formData.append('file', dataUrl);
  formData.append('upload_preset', UPLOAD_PRESET);
  if (folder) {
    formData.append('folder', folder);
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Cloudinary upload failed (${response.status})`);
  }

  const payload = (await response.json()) as { secure_url?: unknown };
  const secureUrl = validateSecureUrl(payload.secure_url);
  if (!secureUrl) {
    throw new Error('Cloudinary returned an invalid media URL');
  }

  return resourceType === 'image' ? optimizeCloudinaryImageUrl(secureUrl) : secureUrl;
}

/**
 * Uploads a base64 image data URL to Cloudinary when configured.
 * Passes through empty or already-hosted URLs unchanged, and falls back
 * cleanly to the compressed data URL if Cloudinary env vars are not set.
 */
export async function uploadImageWithFallback(
  input: string | undefined | null,
  folder: string
): Promise<string> {
  const value = typeof input === 'string' ? input.trim() : '';
  if (!value) return '';
  if (!value.startsWith(ALLOWED_IMAGE_MIME_PREFIX)) return value;
  if (!isCloudinaryConfigured()) return value;

  return uploadToCloudinary(value, 'image', folder);
}

/**
 * Uploads a base64 audio data URL to Cloudinary (resource_type: video) when configured.
 * Passes through empty or already-hosted URLs unchanged, and falls back
 * cleanly to the original data URL if Cloudinary env vars are not set.
 */
export async function uploadAudioWithFallback(
  input: string | undefined | null,
  folder: string
): Promise<string> {
  const value = typeof input === 'string' ? input.trim() : '';
  if (!value) return '';
  if (!value.startsWith(ALLOWED_AUDIO_MIME_PREFIX)) return value;
  if (!isCloudinaryConfigured()) return value;

  return uploadToCloudinary(value, 'video', folder);
}
