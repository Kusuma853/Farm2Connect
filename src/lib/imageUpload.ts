import {
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { storage } from './firebase';

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB raw limit
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function sanitizeFileName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'crop-photo';
}

async function compressImage(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1280;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            resolve(file);
          }
        },
        'image/jpeg',
        0.82
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };

    img.src = objectUrl;
  });
}

export interface UploadCropImageOptions {
  farmerId: string;
  file: File;
  onProgress?: (percent: number) => void;
}

/**
 * Validates, compresses, and uploads a crop photograph to Firebase Storage
 * under `cropListings/{farmerId}/{timestamp}-{filename}.jpg`.
 */
export async function uploadCropImage({
  farmerId,
  file,
  onProgress,
}: UploadCropImageOptions): Promise<string> {
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP photograph.');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('Image is too large. Please select a photo under 8 MB.');
  }

  const compressed = await compressImage(file);
  const safeName = sanitizeFileName(file.name);
  const storagePath = `cropListings/${farmerId}/${Date.now()}-${safeName}.jpg`;
  const storageRef = ref(storage, storagePath);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, compressed, {
      contentType: 'image/jpeg',
      cacheControl: 'public,max-age=31536000',
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && onProgress) {
          const pct = Math.round(
            (snapshot.bytesTransferred / snapshot.totalBytes) * 100
          );
          onProgress(pct);
        }
      },
      (error) => {
        const code = (error as { code?: string }).code ?? '';
        if (
          code === 'storage/unauthorized' ||
          code === 'storage/unauthenticated'
        ) {
          reject(
            new Error(
              'Firebase Storage permissions blocked this upload. Enable Storage rules for authenticated uploads in Firebase Console, or choose a sample photo / paste an HTTPS image URL below.'
            )
          );
          return;
        }
        if (code === 'storage/bucket-not-found' || code === 'storage/unknown') {
          reject(
            new Error(
              'Firebase Storage is not initialized yet for this project. Open Firebase Console → Storage → Get started to enable direct uploads, or use a sample photo / HTTPS image URL below.'
            )
          );
          return;
        }
        reject(
          new Error(
            error.message || 'Image upload failed. Please try again.'
          )
        );
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(
            err instanceof Error
              ? err
              : new Error('Upload succeeded but failed to generate image URL.')
          );
        }
      }
    );
  });
}
