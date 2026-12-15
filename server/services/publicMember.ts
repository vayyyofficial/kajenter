export const PUBLIC_MEMBER_FIELDS = [
  'id',
  'attendance_number',
  'full_name',
  'nickname',
  'role',
  'member_type',
  'photo_number',
] as const;

export type PublicMember = Pick<
  Record<string, unknown>,
  (typeof PUBLIC_MEMBER_FIELDS)[number]
>;

/** Defense-in-depth projection for every unauthenticated member response. */
export function toPublicMember(member: Record<string, unknown>): PublicMember {
  return Object.fromEntries(
    PUBLIC_MEMBER_FIELDS.map((field) => [field, member[field] ?? null]),
  ) as PublicMember;
}

export function toPublicMemberList(data: { guru?: Record<string, unknown>[]; siswa?: Record<string, unknown>[] }) {
  const guru = (data.guru || []).map(toPublicMember);
  const siswa = (data.siswa || []).map(toPublicMember);
  return {
    guru,
    siswa,
    totalGuru: guru.length,
    totalSiswa: siswa.length,
    totalMembers: guru.length + siswa.length,
  };
}
