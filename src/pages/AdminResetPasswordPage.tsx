import React, { useEffect, useState } from 'react';
import { supabaseAuth } from '../services/supabaseAuth';

export const AdminResetPasswordPage: React.FC<{ onNavigate: (route: string) => void }> = ({ onNavigate }) => {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('Memeriksa tautan pemulihan…');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    void supabaseAuth?.auth.getSession().then(({ data }) => {
      if (!active) return;
      setReady(Boolean(data.session));
      setMessage(data.session ? '' : 'Tautan tidak valid atau sudah kedaluwarsa. Minta tautan pemulihan baru.');
    }).catch(() => active && setMessage('Tautan pemulihan tidak dapat diverifikasi.'));
    if (!supabaseAuth) setMessage('Supabase Auth belum dikonfigurasi.');
    return () => { active = false; };
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabaseAuth || password.length < 12 || password !== confirmation) return;
    setSubmitting(true);
    const { error } = await supabaseAuth.auth.updateUser({ password });
    setSubmitting(false);
    if (error) {
      setMessage('Password belum dapat diperbarui. Minta tautan pemulihan baru lalu coba lagi.');
      return;
    }
    await supabaseAuth.auth.signOut();
    setMessage('Password berhasil diperbarui. Silakan masuk dengan password baru.');
    setReady(false);
  };

  return (
    <section className="card" style={{ maxWidth: 460, margin: '4rem auto', padding: '2rem' }}>
      <h1 style={{ marginTop: 0 }}>Atur Ulang Password Admin</h1>
      {message && <p role="status">{message}</p>}
      {ready && (
        <form onSubmit={submit} style={{ display: 'grid', gap: '1rem' }}>
          <label>Password baru<input className="form-input" type="password" autoComplete="new-password" minLength={12} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          <label>Konfirmasi password<input className="form-input" type="password" autoComplete="new-password" minLength={12} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></label>
          <button className="btn btn-primary" disabled={submitting || password.length < 12 || password !== confirmation}>
            {submitting ? 'Menyimpan…' : 'Simpan Password Baru'}
          </button>
        </form>
      )}
      <button className="btn btn-secondary" style={{ marginTop: '1rem' }} onClick={() => onNavigate('/admin')}>Kembali ke login</button>
    </section>
  );
};
