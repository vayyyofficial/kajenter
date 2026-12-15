import bcrypt from 'bcryptjs';
import { CONFIG } from '../config.js';
import { query } from './index.js';

export async function seedDatabase() {
  const now = new Date().toISOString();

  // Seed the initial admin hash from an environment-only bootstrap password.
  const existingAdmin = query.get('SELECT * FROM admin_auth_state WHERE id = 1');
  if (!existingAdmin) {
    const initialPassword = CONFIG.ADMIN_INITIAL_PASSWORD;
    if (!initialPassword) throw new Error('ADMIN_INITIAL_PASSWORD must be set to initialize the admin account.');
    const initialHash = await bcrypt.hash(initialPassword, 10);
    query.run(
      `INSERT INTO admin_auth_state (id, password_hash, failed_attempts, locked_until, last_failed_at, last_password_change, updated_at)
       VALUES (1, ?, 0, NULL, NULL, ?, ?)`,
      initialHash,
      now,
      now
    );
    console.log('🔒 Secret Admin initial password seeded securely (hashed).');
  }

  // 2. Seed Website Settings
  const existingSettings = query.get("SELECT * FROM website_settings WHERE key = 'class_name'");
  if (!existingSettings) {
    query.run(
      `INSERT OR REPLACE INTO website_settings (key, value, description, updated_at)
       VALUES ('class_name', 'X ICP TKJ', 'Nama kelas', ?)`,
      now
    );
    query.run(
      `INSERT OR REPLACE INTO website_settings (key, value, description, updated_at)
       VALUES ('school_name', 'SMK Telkom Malang', 'Nama sekolah', ?)`,
      now
    );
    query.run(
      `INSERT OR REPLACE INTO website_settings (key, value, description, updated_at)
       VALUES ('school_program', 'SMK Telkom Malang — International Class Program (TKJ)', 'Program kejuruan', ?)`,
      now
    );
    query.run(
      `INSERT OR REPLACE INTO website_settings (key, value, description, updated_at)
       VALUES ('logo_url', '/assets/Logo-Kelas.png', 'Path logo utama kelas', ?)`,
      now
    );
    query.run(
      `INSERT OR REPLACE INTO website_settings (key, value, description, updated_at)
       VALUES ('class_description', 'Portal digital resmi kelas X ICP TKJ — SMK Telkom Malang. Menampilkan galeri kegiatan kejuruan, direktori tenaga pendidik dan seluruh siswa terpadu.', 'Deskripsi kelas', ?)`,
      now
    );
  }

  // 3. Seed Members if empty
  const memberCount = query.get<any>('SELECT COUNT(*) as count FROM members')?.count || 0;
  if (memberCount === 0) {
    console.log('🌱 Seeding members (1 Guru & 20 Siswa)...');

    // Synthetic local-development teacher profile. Never seed real student data.
    query.run(
      `INSERT INTO members (attendance_number, full_name, nickname, birth_place, birth_date, email, role, member_type, photo_number, phone, created_at, updated_at)
       VALUES (NULL, ?, ?, ?, ?, ?, ?, 'guru', 'guru_01', ?, ?, ?)`,
      'Guru Contoh',
      'Guru',
      'Kota Contoh',
      '1990-01-01',
      'guru@example.invalid',
      'Wali Kelas',
      '+620000000000',
      now,
      now
    );

    // Synthetic roster used only to demonstrate the local development UI.
    const students = [
      { no: 1, name: 'Siswa Contoh 01', nick: 'Contoh 01', place: 'Kota Contoh', date: '2008-01-01', email: 'siswa01@example.invalid', role: 'Ketua Kelas' },
      { no: 2, name: 'Siswa Contoh 02', nick: 'Contoh 02', place: 'Kota Contoh', date: '2008-01-02', email: 'siswa02@example.invalid', role: 'Wakil Ketua' },
      { no: 3, name: 'Siswa Contoh 03', nick: 'Contoh 03', place: 'Kota Contoh', date: '2008-01-03', email: 'siswa03@example.invalid', role: 'Sekretaris' },
      { no: 4, name: 'Siswa Contoh 04', nick: 'Contoh 04', place: 'Kota Contoh', date: '2008-01-04', email: 'siswa04@example.invalid', role: 'Bendahara' },
      ...Array.from({ length: 16 }, (_, index) => {
        const no = index + 5;
        const suffix = String(no).padStart(2, '0');
        return { no, name: `Siswa Contoh ${suffix}`, nick: `Contoh ${suffix}`, place: 'Kota Contoh', date: `2008-01-${suffix}`, email: `siswa${suffix}@example.invalid`, role: 'Siswa' };
      }),
    ];

    for (const s of students) {
      const photoNumber = String(s.no).padStart(2, '0');
      query.run(
        `INSERT INTO members (attendance_number, full_name, nickname, birth_place, birth_date, email, role, member_type, photo_number, phone, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'siswa', ?, ?, ?, ?)`,
        s.no,
        s.name,
        s.nick,
        s.place,
        s.date,
        s.email,
        s.role,
        photoNumber,
        `+6281234567${photoNumber}`,
        now,
        now
      );
    }
  }

  // 4. Seed Gallery if empty
  const galleryCount = query.get<any>('SELECT COUNT(*) as count FROM gallery')?.count || 0;
  if (galleryCount === 0) {
    console.log('🌱 Seeding gallery items...');
    const galleryItems = [
      {
        title: 'Praktikum Konfigurasi Server Rack & Switch Cisco',
        event: 'Lab Komputer Jaringan 1',
        category: 'Proyek TKJ',
        desc: 'Sesi praktikum cabling UTP Cat6, patch panel punch down, dan instalasi switch Cisco Catalyst 2960 di rack server kelas X ICP TKJ.',
        img: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1200&q=80',
        date: '2026-09-28',
        author: 'Siswa Contoh 01',
      },
      {
        title: 'Kunjungan Industri & Eksplorasi Data Center Tier-3',
        event: 'Kunjungan Industri TKJ',
        category: 'Event Sekolah',
        desc: 'Siswa kelas X ICP TKJ melihat secara langsung operasional server cloud, cooling system precision air conditioning, dan redundancy power supply UPS.',
        img: 'https://images.unsplash.com/photo-1544197150-b99a580bb7a8?w=1200&q=80',
        date: '2026-09-15',
        author: 'Guru Contoh',
      },
      {
        title: 'Workshop Cyber Security & Ethical Hacking',
        event: 'Seminar Nasional Keamanan Siber',
        category: 'Kegiatan',
        desc: 'Pelatihan dasar penetration testing, network sniffing Wireshark, dan kesadaran pertahanan terhadap serangan phishing dan brute force.',
        img: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=1200&q=80',
        date: '2026-10-02',
        author: 'Siswa Contoh 03',
      },
      {
        title: 'Class Meeting & E-Sports Valorant Championship',
        event: 'Class Meeting Semester Ganjil',
        category: 'Kegiatan',
        desc: 'Keseruan kekompakan tim X ICP TKJ dalam turnamen e-sports antar kelas kejuruan, meraih juara 1 se-sekolah.',
        img: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=1200&q=80',
        date: '2026-10-08',
        author: 'Siswa Contoh 04',
      },
      {
        title: 'Peringatan Hari Guru & Apresiasi Wali Kelas',
        event: 'Apresiasi Guru',
        category: 'Dokumentasi',
        desc: 'Contoh dokumentasi apresiasi siswa kepada wali kelas.',
        img: 'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?w=1200&q=80',
        date: '2026-10-10',
        author: 'Siswa Contoh 02',
      },
      {
        title: 'Karantina Persiapan Sertifikasi Mikrotik MTCNA',
        event: 'Sertifikasi Internasional TKJ',
        category: 'Proyek TKJ',
        desc: 'Simulasi lab intensif pengenalan RouterOS, firewall filtering, NAT masquerade, dan bandwidth management queue tree.',
        img: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=1200&q=80',
        date: '2026-10-12',
        author: 'Guru Contoh',
      },
    ];

    for (const g of galleryItems) {
      query.run(
        `INSERT INTO gallery (title, event_identity, category, description, image_path, event_date, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        g.title,
        g.event,
        g.category,
        g.desc,
        g.img,
        g.date,
        g.author,
        now,
        now
      );
    }
  }

  // 5. Seed Social Media if empty
  const socialCount = query.get<any>('SELECT COUNT(*) as count FROM social_media')?.count || 0;
  if (socialCount === 0) {
    console.log('🌱 Seeding social media...');
    const socials = [
      { platform: 'Instagram', username: '@xicp.tkj', url: 'https://instagram.com/xicp.tkj', icon: 'Instagram' },
      { platform: 'TikTok', username: '@xicp_tkj.official', url: 'https://tiktok.com/@xicp_tkj.official', icon: 'Video' },
      { platform: 'Discord', username: 'X ICP TKJ Community', url: 'https://discord.gg/xicptkj', icon: 'Discord' },
    ];

    for (const s of socials) {
      query.run(
        `INSERT INTO social_media (platform, username, url, icon, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)`,
        s.platform,
        s.username,
        s.url,
        s.icon,
        now,
        now
      );
    }
  }

  // 6. Seed initial audit log if empty
  const logCount = query.get<any>('SELECT COUNT(*) as count FROM activity_logs')?.count || 0;
  if (logCount === 0) {
    query.run(
      `INSERT INTO activity_logs (user_name, action, entity_type, details, created_at)
       VALUES ('System', 'INITIALIZE', 'SYSTEM', 'Inisialisasi sistem database portal digital X ICP TKJ', ?)`,
      now
    );
  }

  console.log('✅ Database initialization and seed check completed.');
}
