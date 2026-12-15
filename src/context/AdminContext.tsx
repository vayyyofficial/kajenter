import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { clearAdminMemorySession, setAdminApiToken } from '../services/adminSession';
import { supabaseAuth } from '../services/supabaseAuth';

interface AdminContextType {
  isAdmin: boolean;
  adminToken: string | null;
  adminEmail: string | null;
  isSessionLoading: boolean;
  isLocked: boolean;
  lockoutRemainingMs: number;
  attemptsRemaining: number;
  verifyPassword: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  requestPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  updatePassword: (currentPassword: string, newPassword: string, confirmPassword: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  refreshLockoutStatus: () => Promise<void>;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSessionLoading, setIsSessionLoading] = useState(true);

  const validateSession = useCallback(async (token: string | null, email: string | null) => {
    if (!token || !email) {
      clearAdminMemorySession();
      setAdminApiToken(null);
      setAdminToken(null);
      setAdminEmail(null);
      setIsAdmin(false);
      return false;
    }

    setAdminApiToken(token);
    try {
      const result = await api.auth.checkAdminSession();
      if (!result.valid) throw new Error('Admin access is unavailable.');
      setAdminToken(token);
      setAdminEmail(email);
      setIsAdmin(true);
      return true;
    } catch {
      setAdminApiToken(null);
      setAdminToken(null);
      setAdminEmail(null);
      setIsAdmin(false);
      return false;
    }
  }, []);

  useEffect(() => {
    const client = supabaseAuth;
    if (!client) {
      setIsSessionLoading(false);
      return;
    }
    let active = true;
    void client.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const session = data.session;
      const valid = await validateSession(session?.access_token ?? null, session?.user.email ?? null);
      if (!valid && session) await client.auth.signOut();
      if (active) setIsSessionLoading(false);
    }).catch(() => active && setIsSessionLoading(false));

    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (!session) {
        void validateSession(null, null);
      } else {
        void validateSession(session.access_token, session.user.email ?? null);
      }
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [validateSession]);

  const verifyPassword = async (email: string, password: string) => {
    if (!supabaseAuth) return { success: false, error: 'Supabase Auth belum dikonfigurasi untuk frontend.' };
    const normalizedEmail = email.trim().toLowerCase();
    const { data, error } = await supabaseAuth.auth.signInWithPassword({ email: normalizedEmail, password });
    if (error || !data.session) return { success: false, error: 'Email atau password tidak valid.' };
    const valid = await validateSession(data.session.access_token, data.user.email ?? null);
    if (!valid) {
      await supabaseAuth.auth.signOut();
      return { success: false, error: 'Akun ini tidak diizinkan mengakses panel admin.' };
    }
    return { success: true };
  };

  const requestPasswordReset = async (email: string) => {
    if (!supabaseAuth) return { success: false, error: 'Supabase Auth belum dikonfigurasi untuk frontend.' };
    const { error } = await supabaseAuth.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/admin/reset-password`,
    });
    return error ? { success: false, error: 'Permintaan pemulihan tidak dapat dikirim. Coba lagi nanti.' } : { success: true };
  };

  const updatePassword = async (currentPassword: string, newPassword: string, confirmPassword: string) => {
    if (!supabaseAuth || !adminEmail) return { success: false, error: 'Sesi admin tidak tersedia.' };
    if (newPassword.length < 12) return { success: false, error: 'Gunakan password minimal 12 karakter.' };
    if (newPassword !== confirmPassword) return { success: false, error: 'Konfirmasi password tidak cocok.' };
    const { error: verifyError } = await supabaseAuth.auth.signInWithPassword({ email: adminEmail, password: currentPassword });
    if (verifyError) return { success: false, error: 'Password saat ini tidak valid.' };
    const { error } = await supabaseAuth.auth.updateUser({ password: newPassword });
    if (error) return { success: false, error: 'Password belum dapat diperbarui.' };
    const { data } = await supabaseAuth.auth.getSession();
    if (data.session) setAdminApiToken(data.session.access_token);
    return { success: true };
  };

  const logout = useCallback(() => {
    if (supabaseAuth) void supabaseAuth.auth.signOut();
    clearAdminMemorySession();
    setAdminApiToken(null);
    setAdminToken(null);
    setAdminEmail(null);
    setIsAdmin(false);
  }, []);

  return (
    <AdminContext.Provider value={{
      isAdmin, adminToken, adminEmail, isSessionLoading, isLocked: false,
      lockoutRemainingMs: 0, attemptsRemaining: 0, verifyPassword,
      requestPasswordReset, updatePassword, logout,
      refreshLockoutStatus: async () => undefined,
    }}>
      {children}
    </AdminContext.Provider>
  );
};

export const useAdmin = () => {
  const context = useContext(AdminContext);
  if (!context) throw new Error('useAdmin must be used within an AdminProvider');
  return context;
};
