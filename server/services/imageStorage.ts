import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { CONFIG } from '../config.js';
import { removeFromSupabaseStorage, uploadToSupabaseStorage } from '../db/supabase.js';

const allowedImageTypes: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export function getVerifiedImageMime(file: Pick<Express.Multer.File, 'originalname' | 'mimetype' | 'buffer'>): string | null {
  const extension = path.extname(file.originalname).toLowerCase();
  const expectedMime = allowedImageTypes[extension];
  if (!expectedMime || file.mimetype.toLowerCase() !== expectedMime) return null;

  const buffer = file.buffer;
  let detectedMime: string | null = null;
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    detectedMime = 'image/jpeg';
  } else if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    detectedMime = 'image/png';
  } else if (buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii'))) {
    detectedMime = 'image/gif';
  } else if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    detectedMime = 'image/webp';
  }
  return detectedMime === expectedMime ? detectedMime : null;
}

export function isAllowedImageUpload(file: Pick<Express.Multer.File, 'originalname' | 'mimetype'>): boolean {
  return allowedImageTypes[path.extname(file.originalname).toLowerCase()] === file.mimetype.toLowerCase();
}

export type StoredImage = { url: string; cleanup: () => Promise<void> };

export async function storeImage(buffer: Buffer, originalName: string, mimetype: string): Promise<StoredImage> {
  const ext = path.extname(originalName).toLowerCase();
  const safeName = `img-${randomUUID()}${ext}`;
  if (CONFIG.IS_SUPABASE_CONFIGURED) {
    const uploaded = await uploadToSupabaseStorage(buffer, safeName, mimetype);
    return { url: uploaded.url, cleanup: () => removeFromSupabaseStorage(uploaded.path) };
  }

  const uploadDir = path.join(CONFIG.PUBLIC_DIR, 'uploads');
  await fs.mkdir(uploadDir, { recursive: true });
  const localPath = path.join(uploadDir, safeName);
  await fs.writeFile(localPath, buffer, { flag: 'wx' });
  return { url: `/uploads/${safeName}`, cleanup: () => fs.rm(localPath, { force: true }) };
}
