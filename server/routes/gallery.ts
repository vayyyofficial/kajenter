import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { dbService } from '../db/index.js';
import { requireAdmin, recordAuditLog } from '../middleware/auth.js';
import { broadcastSync } from '../sync.js';
import { getVerifiedImageMime, isAllowedImageUpload, storeImage } from '../services/imageStorage.js';
import { persistImagesAndCommit } from '../services/galleryUploadTransaction.js';

const router = Router();
const galleryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 20 },
  fileFilter: (_req, file, callback) => {
    if (!isAllowedImageUpload(file)) {
      callback(new Error('Format file tidak didukung. Harap unggah JPG, PNG, WebP, atau GIF.'));
      return;
    }
    callback(null, true);
  },
});
const parseGalleryUploads: RequestHandler = (req, res, next) => {
  galleryUpload.array('images', 20)(req, res, (error) => {
    if (error) {
      res.status(400).json({ success: false, error: error.message || 'File upload tidak valid.' });
      return;
    }
    next();
  });
};

class GalleryUploadValidationError extends Error {}

function metadataFromRequest(value: unknown): any {
  if (typeof value !== 'string') throw new GalleryUploadValidationError('Metadata galeri tidak valid.');
  try { return JSON.parse(value); } catch { throw new GalleryUploadValidationError('Metadata galeri tidak valid.'); }
}

function resolvePhotoUploads(photos: unknown, files: Express.Multer.File[]): { photos: string[]; indices: number[] } {
  if (!Array.isArray(photos)) throw new GalleryUploadValidationError('Daftar foto galeri tidak valid.');
  const indices: number[] = [];
  const resolved = photos.map((value) => {
    const photo = String(value ?? '').trim();
    const match = /^__UPLOAD_(\d+)__$/.exec(photo);
    if (!match) return photo;
    const index = Number(match[1]);
    if (!Number.isInteger(index) || index < 0 || index >= files.length || indices.includes(index)) {
      throw new GalleryUploadValidationError('Referensi file upload tidak valid.');
    }
    indices.push(index);
    if (!getVerifiedImageMime(files[index])) throw new GalleryUploadValidationError('Isi file tidak sesuai dengan format gambar yang diizinkan.');
    return photo;
  });
  if (indices.length !== files.length) throw new GalleryUploadValidationError('Seluruh file yang diunggah harus digunakan dalam galeri.');
  return { photos: resolved, indices };
}

// 1. GET /api/gallery (Public access)
router.get('/', async (req, res): Promise<void> => {
  try {
    const { category } = req.query;
    const items = await dbService.gallery.getAll(category as string | undefined);
    res.json({ success: true, data: items });
  } catch (err: any) {
    console.error('Get gallery error:', err);
    res.status(500).json({ success: false, error: 'Gagal memuat galeri kegiatan.' });
  }
});

// 2. GET /api/gallery/:id (Public access)
router.get('/:id', async (req, res): Promise<void> => {
  try {
    const item = await dbService.gallery.getById(req.params.id);
    if (!item) {
      res.status(404).json({ success: false, error: 'Foto kegiatan tidak ditemukan.' });
      return;
    }
    res.json({ success: true, data: item });
  } catch (err: any) {
    console.error('Get gallery by ID error:', err);
    res.status(500).json({ success: false, error: 'Gagal memuat detail foto kegiatan.' });
  }
});

// 3. POST /api/gallery (Admin only)
router.post('/', requireAdmin, async (req, res): Promise<void> => {
  try {
    const { title, eventIdentity, category, description, imagePath, photos, images, eventDate, dokumentator, createdBy } = req.body;

    const rawPhotos = Array.isArray(photos) ? photos : (Array.isArray(images) ? images : (imagePath ? [imagePath] : []));
    const cleanPhotos = rawPhotos.map((p: any) => String(p || '').trim()).filter(Boolean);

    if (!title || !eventIdentity || !description || cleanPhotos.length === 0 || !eventDate) {
      res.status(400).json({
        success: false,
        error: 'Judul, identitas kegiatan, deskripsi, setidaknya satu foto, dan tanggal wajib diisi.',
      });
      return;
    }

    const docName = (dokumentator || createdBy || 'Tim Dokumentasi').trim();

    const created = await dbService.gallery.create({
      title: title.trim(),
      eventIdentity: eventIdentity.trim(),
      category: category || 'Kegiatan',
      description: description.trim(),
      imagePath: cleanPhotos[0],
      photos: cleanPhotos,
      eventDate,
      createdBy: docName,
    });

    recordAuditLog(
      'Admin',
      'CREATE',
      'GALLERY',
      `Menambahkan dokumentasi: "${title}" (${eventIdentity}) [${cleanPhotos.length} Foto] [Dokumentator: ${docName}]`
    );

    // Multi-user real-time broadcast
    broadcastSync('gallery', 'CREATE', { id: (created as any).id });

    res.status(201).json({
      success: true,
      message: 'Foto kegiatan berhasil ditambahkan ke galeri.',
      data: created,
    });
  } catch (err: any) {
    console.error('Add gallery error:', err);
    res.status(500).json({ success: false, error: err.message || 'Gagal menambahkan dokumentasi kegiatan.' });
  }
});

// Upload files and persist their gallery metadata in one request. If either
// Storage or the database write fails, only the newly uploaded objects are
// removed; existing gallery images are never touched.
async function saveGalleryWithUploads(req: any, res: any, existingId?: string): Promise<void> {
  try {
    const metadata = metadataFromRequest(req.body.metadata);
    const files = (req.files || []) as Express.Multer.File[];
    const resolved = resolvePhotoUploads(metadata.photos, files);
    let savedPhotos: string[] = [];
    const result = await persistImagesAndCommit(
      resolved.indices.map((index) => files[index]),
      async (file) => {
        const mime = getVerifiedImageMime(file);
        if (!mime) throw new GalleryUploadValidationError('Isi file tidak sesuai dengan format gambar yang diizinkan.');
        return storeImage(file.buffer, file.originalname, mime);
      },
      async (uploadedUrls) => {
        const byIndex: string[] = [];
        resolved.indices.forEach((fileIndex, uploadIndex) => { byIndex[fileIndex] = uploadedUrls[uploadIndex]; });
        const photos = resolved.photos.map((photo) => {
          const match = /^__UPLOAD_(\d+)__$/.exec(photo);
          return match ? byIndex[Number(match[1])] : photo;
        }).map((photo) => photo.trim()).filter(Boolean);

        const { title, eventIdentity, description, eventDate } = metadata;
        if (!title?.trim() || !eventIdentity?.trim() || !description?.trim() || photos.length === 0 || !eventDate) {
          throw new GalleryUploadValidationError('Judul, identitas kegiatan, deskripsi, setidaknya satu foto, dan tanggal wajib diisi.');
        }
        savedPhotos = photos;
        const docName = String(metadata.dokumentator || metadata.createdBy || 'Tim Dokumentasi').trim();
        const payload = {
          title: title.trim(),
          eventIdentity: eventIdentity.trim(),
          category: metadata.category || 'Kegiatan',
          description: description.trim(),
          imagePath: photos[0],
          photos,
          eventDate,
          createdBy: docName,
        };

        return existingId
          ? dbService.gallery.update(existingId, payload)
          : dbService.gallery.create(payload);
      },
    );
    if (!result) throw new Error('Dokumentasi galeri tidak ditemukan.');

    recordAuditLog('Admin', existingId ? 'UPDATE' : 'CREATE', 'GALLERY', `${existingId ? 'Memperbarui' : 'Menambahkan'} dokumentasi: ${savedPhotos.length} foto`);
    broadcastSync('gallery', existingId ? 'UPDATE' : 'CREATE', { id: existingId || (result as any).id });
    res.status(existingId ? 200 : 201).json({ success: true, message: 'Dokumentasi berhasil disimpan.', data: result });
  } catch (err: any) {
    console.error('Save gallery with uploads error:', err);
    const isValidationError = err instanceof GalleryUploadValidationError;
    res.status(isValidationError ? 400 : 500).json({
      success: false,
      error: isValidationError ? err.message : 'Gagal menyimpan dokumentasi dan foto. Silakan coba lagi.',
    });
  }
}

router.post('/with-uploads', requireAdmin, parseGalleryUploads, async (req, res): Promise<void> => {
  await saveGalleryWithUploads(req, res);
});

router.put('/:id/with-uploads', requireAdmin, parseGalleryUploads, async (req, res): Promise<void> => {
  await saveGalleryWithUploads(req, res, String(req.params.id));
});

// 4. PUT /api/gallery/:id (Admin only)
router.put('/:id', requireAdmin, async (req, res): Promise<void> => {
  try {
    const { title, eventIdentity, category, description, imagePath, photos, images, eventDate, dokumentator, createdBy } = req.body;

    const docName = dokumentator !== undefined ? (dokumentator ? dokumentator.trim() : 'Tim Dokumentasi') : (createdBy ? createdBy.trim() : undefined);

    let cleanPhotos: string[] | undefined = undefined;
    if (Array.isArray(photos)) {
      cleanPhotos = photos.map((p: any) => String(p || '').trim()).filter(Boolean);
    } else if (Array.isArray(images)) {
      cleanPhotos = images.map((p: any) => String(p || '').trim()).filter(Boolean);
    }

    const updated = await dbService.gallery.update(String(req.params.id), {
      title,
      eventIdentity,
      category,
      description,
      imagePath: cleanPhotos && cleanPhotos.length > 0 ? cleanPhotos[0] : (imagePath ? imagePath.trim() : undefined),
      photos: cleanPhotos,
      eventDate,
      createdBy: docName,
    });

    recordAuditLog(
      'Admin',
      'UPDATE',
      'GALLERY',
      `Memperbarui dokumentasi: "${title || (updated as any)?.title || 'Foto'}"`
    );

    // Multi-user real-time broadcast
    broadcastSync('gallery', 'UPDATE', { id: req.params.id });

    res.json({ success: true, message: 'Foto kegiatan berhasil diperbarui.', data: updated });
  } catch (err: any) {
    console.error('Update gallery error:', err);
    res.status(500).json({ success: false, error: err.message || 'Gagal memperbarui foto kegiatan.' });
  }
});

// 5. DELETE /api/gallery/:id (Admin only)
router.delete('/:id', requireAdmin, async (req, res): Promise<void> => {
  try {
    const deleted = await dbService.gallery.delete(String(req.params.id));

    recordAuditLog(
      'Admin',
      'DELETE',
      'GALLERY',
      `Menghapus dokumentasi: "${(deleted as any)?.title || 'Foto'}"`
    );

    // Multi-user real-time broadcast
    broadcastSync('gallery', 'DELETE', { id: req.params.id });

    res.json({ success: true, message: 'Foto kegiatan berhasil dihapus.' });
  } catch (err: any) {
    console.error('Delete gallery error:', err);
    res.status(500).json({ success: false, error: err.message || 'Gagal menghapus foto kegiatan.' });
  }
});

export default router;
