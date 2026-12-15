import React, { useState, useEffect } from 'react';
import { Member } from '../../types';
import { Modal } from '../common/Modal';
import { MemberPhotoModal } from './MemberPhotoModal';
import { getMemberPhotoUrl, getDefaultAvatar } from '../../utils/avatar';
import { useLanguage } from '../../context/LanguageContext';

interface MemberDetailModalProps {
  member: Member | null;
  isOpen: boolean;
  onClose: () => void;
}

export const MemberDetailModal: React.FC<MemberDetailModalProps> = ({
  member,
  isOpen,
  onClose,
}) => {
  const { t } = useLanguage();
  const [imgError, setImgError] = useState(false);
  const [isFullPhotoOpen, setIsFullPhotoOpen] = useState(false);

  useEffect(() => {
    setIsFullPhotoOpen(false);
    setImgError(false);
  }, [member, isOpen]);

  if (!member) return null;

  const { src: initialPhotoSrc } = getMemberPhotoUrl(member);
  const photoSrc = imgError ? getDefaultAvatar() : initialPhotoSrc;

  const isTeacher = member.member_type === 'guru';

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={isTeacher ? t.memberDetail.teacherHeader : t.memberDetail.studentHeader}
        size="md"
      >
        <div
          className="member-modal-content"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
            gap: '1.75rem',
            alignItems: 'center',
          }}
        >
          {/* Left Side: Avatar, Name, and Role Highlights */}
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            {/* 
              Requirement #1 & #2:
              Clicking the photo opens the Full Photo Viewer.
              Strictly NO zoom icons, NO buttons, NO overlays, NO "Lihat Foto" text.
              Looks completely natural like a regular profile photo.
            */}
            <div
              onClick={() => setIsFullPhotoOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsFullPhotoOpen(true);
                }
              }}
              role="button"
              tabIndex={0}
              aria-label={`${t.memberDetail.clickToViewFullPhoto} - ${member.full_name}`}
              title={t.memberDetail.clickToViewFullPhoto}
              style={{
                width: 130,
                height: 130,
                borderRadius: '50%',
                overflow: 'hidden',
                border: '4px solid var(--border-color)',
                boxShadow: 'var(--shadow-lg)',
                backgroundColor: 'var(--bg-surface)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '1rem',
                flexShrink: 0,
                cursor: 'pointer',
                transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease',
                outline: 'none',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'scale(1.04)';
                e.currentTarget.style.boxShadow = '0 12px 28px rgba(0, 0, 0, 0.25)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'scale(1)';
                e.currentTarget.style.boxShadow = 'var(--shadow-lg)';
              }}
            >
              <img
                src={photoSrc}
                alt={member.full_name}
                onError={() => {
                  if (!imgError) setImgError(true);
                }}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  display: 'block',
                  pointerEvents: 'none',
                }}
                draggable={false}
              />
            </div>

            <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-main)', margin: '0 0 0.25rem 0', lineHeight: 1.25 }}>
              {member.full_name}
            </h3>

            {member.nickname && member.member_type !== 'guru' && (
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: '0 0 0.75rem 0' }}>
                {t.memberDetail.nickname}: <strong style={{ color: 'var(--text-main)' }}>{member.nickname}</strong>
              </p>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
              <span
                className={
                  isTeacher
                    ? 'badge badge-primary'
                    : member.role === 'Developer'
                    ? 'badge badge-developer'
                    : member.role !== 'Siswa'
                    ? 'badge badge-warning'
                    : 'badge badge-neutral'
                }
                style={{ fontSize: '0.8125rem', padding: '0.35rem 0.85rem', fontWeight: 700 }}
              >
                {isTeacher
                  ? `${t.members.roleHomeroom} • ${member.role}`
                  : member.role === 'Siswa'
                  ? t.members.roleStudent
                  : member.role}
              </span>

              {member.attendance_number && (
                <span className="badge badge-neutral" style={{ fontSize: '0.8125rem', padding: '0.35rem 0.85rem' }}>
                  {t.members.attendanceBadge(member.attendance_number)}
                </span>
              )}
            </div>
          </div>


        </div>
      </Modal>

      {/* 
        Dedicated Full Photo Viewer Modal (Photo ONLY, no other info)
      */}
      <MemberPhotoModal
        photoSrc={photoSrc}
        altText={member.full_name}
        isOpen={isFullPhotoOpen}
        onClose={() => setIsFullPhotoOpen(false)}
      />
    </>
  );
};
