import { Router } from 'express';
import { dbService } from '../db/index.js';
import { requireAdmin, recordAuditLog } from '../middleware/auth.js';
import { broadcastSync } from '../sync.js';
import { toPublicMember, toPublicMemberList } from '../services/publicMember.js';

type MembersRouteDependencies = {
  members: typeof dbService.members;
  requireAdmin: typeof requireAdmin;
};

export function createMembersRouter(overrides: Partial<MembersRouteDependencies> = {}) {
const router = Router();
const membersDb = overrides.members || dbService.members;
const authorizeAdmin = overrides.requireAdmin || requireAdmin;

// Public roster DTO keeps private contact and birth data on the admin API only.
// 1. GET /api/members (Public, whitelisted fields only)
router.get('/', async (_req, res): Promise<void> => {
  try {
    const data = await membersDb.getPublicAll();
    res.json({
      success: true,
      data: toPublicMemberList(data),
    });
  } catch (err: any) {
    console.error('Get members error:', err);
    res.status(500).json({ success: false, error: 'Gagal memuat data anggota kelas.' });
  }
});

// Full member directory for the authenticated admin panel.
router.get('/admin', authorizeAdmin, async (_req, res): Promise<void> => {
  try {
    const data = await membersDb.getAll();
    res.json({ success: true, data });
  } catch (err: any) {
    console.error('Get admin members error:', err);
    res.status(500).json({ success: false, error: 'Gagal memuat data anggota.' });
  }
});

// 2. GET /api/members/:id (Public, whitelisted fields only)
router.get('/:id', async (req, res): Promise<void> => {
  try {
    const member = await membersDb.getPublicById(req.params.id);
    if (!member) {
      res.status(404).json({ success: false, error: 'Anggota tidak ditemukan.' });
      return;
    }
    res.json({ success: true, data: toPublicMember(member) });
  } catch (err: any) {
    console.error('Get member by ID error:', err);
    res.status(500).json({ success: false, error: 'Gagal memuat detail anggota.' });
  }
});

// 3. POST /api/members (Admin or Developer)
router.post('/', authorizeAdmin, async (req: any, res): Promise<void> => {
  try {
    const {
      fullName,
      nickname,
      birthPlace,
      birthDate,
      email,
      role,
      memberType,
      attendanceNumber,
      phone,
      customPhotoNumber,
    } = req.body;

    if (!fullName || !role || !memberType) {
      res.status(400).json({ success: false, error: 'Nama lengkap, role, dan jenis anggota wajib diisi.' });
      return;
    }

    let photoNumber: string | null = null;
    let attNum: number | null = null;

    if (memberType === 'siswa') {
      if (!attendanceNumber) {
        res.status(400).json({ success: false, error: 'Nomor absen wajib diisi untuk siswa.' });
        return;
      }
      attNum = parseInt(attendanceNumber, 10);
      photoNumber = customPhotoNumber?.trim() || String(attNum).padStart(2, '0');

      // Check unique attendance number for siswa
      const isDuplicate = await membersDb.checkDuplicateAttendance(attNum);
      if (isDuplicate) {
        res.status(400).json({
          success: false,
          error: `Nomor absen ${String(attNum).padStart(2, '0')} sudah digunakan oleh siswa lain.`,
        });
        return;
      }
    } else {
      // Guru: Admin can add multiple teachers without artificial limits
      photoNumber = customPhotoNumber?.trim() || null;
    }

    const finalBirthPlace = birthPlace?.trim() || 'Malang';
    const finalEmail = email?.trim() || '';

    const created = await membersDb.create({
      attendanceNumber: attNum,
      fullName: fullName.trim(),
      nickname: nickname?.trim() || null,
      birthPlace: finalBirthPlace,
      birthDate: birthDate || null,
      email: finalEmail,
      role: role.trim(),
      memberType,
      photoNumber,
      phone: phone?.trim() || null,
    });

    const actor = req.admin ? 'Admin' : (req.memberUser?.email || 'Developer');
    recordAuditLog(
      actor,
      'CREATE',
      'MEMBER',
      `Menambahkan anggota baru: ${fullName} (${role}, Absen: ${photoNumber || '-'})`
    );

    // Multi-user real-time broadcast
    broadcastSync('members', 'CREATE', { id: (created as any).id });

    res.status(201).json({
      success: true,
      message: `${memberType === 'guru' ? 'Guru' : 'Siswa'} berhasil ditambahkan.`,
      data: {
        id: (created as any).id,
        photoNumber,
        mappedPhotoPath: photoNumber
          ? (photoNumber.startsWith('http') || photoNumber.startsWith('/')
            ? photoNumber
            : `/foto-anggota/${photoNumber}.jpg`)
          : null,
      },
    });
  } catch (err: any) {
    console.error('Add member error:', err);
    res.status(500).json({ success: false, error: err.message || 'Gagal menambahkan anggota.' });
  }
});

// 4. PUT /api/members/:id (Admin or Developer)
router.put('/:id', authorizeAdmin, async (req: any, res): Promise<void> => {
  try {
    const memberId = req.params.id;
    const existing = await membersDb.getById(memberId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'Anggota tidak ditemukan.' });
      return;
    }

    const {
      fullName,
      nickname,
      birthPlace,
      birthDate,
      email,
      role,
      memberType,
      attendanceNumber,
      phone,
      customPhotoNumber,
    } = req.body;

    let attNum = existing.attendance_number;
    let photoNumber = existing.photo_number;

    if (memberType === 'siswa') {
      if (attendanceNumber !== undefined) {
        attNum = parseInt(attendanceNumber, 10);
        // Check unique attendance number excluding self
        const isDuplicate = await membersDb.checkDuplicateAttendance(attNum, memberId);
        if (isDuplicate) {
          res.status(400).json({
            success: false,
            error: `Nomor absen ${String(attNum).padStart(2, '0')} sudah digunakan siswa lain.`,
          });
          return;
        }
      }
      if (customPhotoNumber !== undefined) {
        photoNumber = customPhotoNumber.trim() || null;
      }
    } else if (memberType === 'guru') {
      attNum = null;
      if (customPhotoNumber !== undefined) {
        photoNumber = customPhotoNumber.trim() || null;
      }
    }

    const updated = await membersDb.update(memberId, {
      fullName: fullName !== undefined ? fullName.trim() : existing.full_name,
      nickname: nickname !== undefined ? nickname?.trim() : existing.nickname,
      birthPlace: birthPlace !== undefined ? birthPlace?.trim() : existing.birth_place,
      birthDate: birthDate !== undefined ? birthDate : existing.birth_date,
      email: email !== undefined ? email?.trim() : existing.email,
      role: role !== undefined ? role.trim() : existing.role,
      memberType: memberType || existing.member_type,
      attendanceNumber: attNum,
      photoNumber,
      phone: phone !== undefined ? phone?.trim() : existing.phone,
    });

    const actor = req.admin ? 'Admin' : (req.memberUser?.email || 'Developer');
    recordAuditLog(
      actor,
      'UPDATE',
      'MEMBER',
      `Memperbarui profil anggota: ${fullName || existing.full_name}`
    );

    // Multi-user real-time broadcast
    broadcastSync('members', 'UPDATE', { id: memberId });

    res.json({ success: true, message: 'Data anggota berhasil diperbarui.', data: updated });
  } catch (err: any) {
    console.error('Update member error:', err);
    res.status(500).json({ success: false, error: err.message || 'Gagal memperbarui data anggota.' });
  }
});

// 5. DELETE /api/members/:id (Admin or Developer)
router.delete('/:id', authorizeAdmin, async (req: any, res): Promise<void> => {
  try {
    const deleted = await membersDb.delete(req.params.id);

    const actor = req.admin ? 'Admin' : (req.memberUser?.email || 'Developer');
    recordAuditLog(
      actor,
      'DELETE',
      'MEMBER',
      `Menghapus anggota: ${(deleted as any)?.full_name || 'Anggota'}`
    );

    // Multi-user real-time broadcast
    broadcastSync('members', 'DELETE', { id: req.params.id });

    res.json({ success: true, message: 'Anggota berhasil dihapus.' });
  } catch (err: any) {
    console.error('Delete member error:', err);
    res.status(500).json({ success: false, error: err.message || 'Gagal menghapus anggota.' });
  }
});

return router;
}

const router = createMembersRouter();
export default router;
