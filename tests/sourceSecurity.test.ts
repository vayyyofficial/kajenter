import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import express from 'express';
import { createServer, type Server } from 'node:http';
import { createMembersRouter } from '../server/routes/members.js';
import { toPublicMember } from '../server/services/publicMember.js';

async function startApp(app: express.Express): Promise<{ server: Server; baseUrl: string }> {
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server failed to bind.');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

function testMemberDb() {
  const privateFields = { email: 'private@example.test', phone: 'private', birth_place: 'private', birth_date: 'private' };
  return {
    getPublicAll: async () => ({ guru: [], siswa: [{ id: 7, attendance_number: 1, full_name: 'Student', nickname: null, role: 'Siswa', member_type: 'siswa', photo_number: '01', ...privateFields }] }),
    getPublicById: async () => ({ id: 7, full_name: 'Student', role: 'Siswa', member_type: 'siswa', ...privateFields }),
    getAll: async () => ({ guru: [], siswa: [{ id: 7, full_name: 'Student', email: privateFields.email, phone: privateFields.phone, birth_place: privateFields.birth_place, birth_date: privateFields.birth_date }], totalGuru: 0, totalSiswa: 1, totalMembers: 1 }),
  };
}

describe('member response privacy', () => {
  it('whitelists public fields even when the adapter returns private columns', () => {
    const row = toPublicMember({ id: 1, full_name: 'Student', email: 'private', phone: 'private', birth_place: 'private', birth_date: 'private' });
    assert.deepEqual(Object.keys(row).sort(), ['attendance_number', 'full_name', 'id', 'member_type', 'nickname', 'photo_number', 'role'].sort());
    assert.equal('email' in row, false);
    assert.equal('phone' in row, false);
    assert.equal('birth_date' in row, false);
  });

  it('returns safe public API data and full admin data only after authorization middleware', async (t) => {
    const members = testMemberDb();
    const app = express();
    app.use(express.json());
    const authorizeTestAdmin = (_req: unknown, _res: unknown, next: () => void) => next();
    app.use('/api/members', createMembersRouter({ members: members as any, requireAdmin: authorizeTestAdmin as any }));
    const { server, baseUrl } = await startApp(app);
    t.after(() => server.close());

    const publicResponse = await fetch(`${baseUrl}/api/members`);
    const publicBody = await publicResponse.json() as any;
    assert.equal(publicResponse.status, 200);
    assert.equal(publicBody.data.siswa[0].full_name, 'Student');
    assert.equal('email' in publicBody.data.siswa[0], false);
    assert.equal('phone' in publicBody.data.siswa[0], false);

    const publicDetailResponse = await fetch(`${baseUrl}/api/members/7`);
    const publicDetail = await publicDetailResponse.json() as any;
    assert.equal(publicDetailResponse.status, 200);
    assert.equal('birth_place' in publicDetail.data, false);
    assert.equal('birth_date' in publicDetail.data, false);
    assert.equal('email' in publicDetail.data, false);

    const adminResponse = await fetch(`${baseUrl}/api/members/admin`);
    const adminBody = await adminResponse.json() as any;
    assert.equal(adminResponse.status, 200);
    assert.equal(adminBody.data.siswa[0].email, 'private@example.test');
  });

  it('rejects the real admin members endpoint without a valid session', async (t) => {
    const app = express();
    app.use('/api/members', (await import('../server/routes/members.js')).default);
    const { server, baseUrl } = await startApp(app);
    t.after(() => server.close());
    const requests: Array<[string, RequestInit?]> = [
      [`${baseUrl}/api/members/admin`],
      [`${baseUrl}/api/members`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }],
      [`${baseUrl}/api/members/7`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{}' }],
      [`${baseUrl}/api/members/7`, { method: 'DELETE' }],
    ];
    for (const [url, init] of requests) {
      const response = await fetch(url, init);
      assert.equal(response.status, 401);
    }
  });
});
