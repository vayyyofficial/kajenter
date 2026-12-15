import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { requireAdmin, recordAuditLog } from '../middleware/auth.js';
import { getVerifiedImageMime, isAllowedImageUpload, storeImage } from '../services/imageStorage.js';

const router = Router();

// Memory storage so the file buffer is accessible for cloud storage upload.
const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB per image
    files: 20,
  },
  fileFilter: (_req, file, cb) => {
    if (isAllowedImageUpload(file)) {
      cb(null, true);
    } else {
      cb(new Error('Format file tidak didukung. Harap unggah file gambar JPG, PNG, WebP, atau GIF yang valid.'));
    }
  },
});

// POST /api/upload (Admin only)
router.post('/', requireAdmin, upload.single('image'), async (req, res): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'Tidak ada file gambar yang dipilih.' });
      return;
    }

    const verifiedMime = getVerifiedImageMime(req.file);
    if (!verifiedMime) {
      res.status(400).json({
        success: false,
        error: 'Isi file tidak sesuai dengan format gambar yang diizinkan (JPG, PNG, WebP, GIF).',
      });
      return;
    }

    const storedImage = await storeImage(req.file.buffer, req.file.originalname, verifiedMime);
    const actor = (req as any).admin ? 'Admin' : ((req as any).memberUser?.email || 'Developer');

    recordAuditLog(
      actor,
      'UPLOAD',
      'STORAGE',
      `Mengunggah file gambar (${Math.round(req.file.size / 1024)} KB)`
    );

    res.status(201).json({
      success: true,
      message: 'File berhasil diunggah ke persistent storage.',
      data: {
        url: storedImage.url,
        filename: path.basename(storedImage.url),
        size: req.file.size,
        mimetype: verifiedMime,
      },
    });
  } catch (err: any) {
    console.error('Upload error:', err);
    res.status(500).json({ success: false, error: err.message || 'Gagal mengunggah file gambar.' });
  }
});

// POST /api/upload/multiple (Admin only, up to 20 images)
router.post('/multiple', requireAdmin, upload.array('images', 20), async (req, res): Promise<void> => {
  const storedImages: Array<{ url: string; cleanup: () => Promise<void> }> = [];
  try {
    const files = req.files as Express.Multer.File[] | undefined;
    if (!files || files.length === 0) {
      res.status(400).json({ success: false, error: 'Tidak ada file gambar yang dipilih.' });
      return;
    }

    // Validate every file before persisting any of them to avoid partial uploads.
    const verifiedFiles = files.map((file) => ({ file, mime: getVerifiedImageMime(file) }));

    if (verifiedFiles.some((item) => !item.mime)) {
      res.status(400).json({
        success: false,
        error: 'Satu atau lebih file tidak memiliki isi gambar yang valid. Tidak ada file yang diunggah.',
      });
      return;
    }

    const uploadedResults: Array<{ filename: string; url: string; size: number; mimetype: string }> = [];

    for (const item of verifiedFiles) {
      const storedImage = await storeImage(item.file.buffer, item.file.originalname, item.mime!);
      storedImages.push(storedImage);

      uploadedResults.push({
        filename: path.basename(storedImage.url),
        url: storedImage.url,
        size: item.file.size,
        mimetype: item.mime!,
      });
    }

    recordAuditLog(
      'Admin',
      'UPLOAD',
      'STORAGE',
      `Mengunggah ${uploadedResults.length} foto ke persistent storage`
    );

    res.status(201).json({
      success: true,
      message: `${uploadedResults.length} file berhasil diunggah ke persistent storage.`,
      data: uploadedResults,
    });
  } catch (err: any) {
    const cleanup = await Promise.allSettled(storedImages.map((image) => image.cleanup()));
    const cleanupFailures = cleanup.filter((result) => result.status === 'rejected').length;
    if (cleanupFailures) console.error(`Multi-image upload cleanup left ${cleanupFailures} untracked file(s).`);
    console.error('Multiple upload error:', err);
    res.status(500).json({ success: false, error: err.message || 'Gagal mengunggah file gambar.' });
  }
});

export default router;
