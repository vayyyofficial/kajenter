import { Request, Response, NextFunction } from 'express';
import { CONFIG } from '../config.js';
import { getSupabaseClient } from '../db/supabase.js';
import { dbService } from '../db/index.js';
import { broadcastSync } from '../sync.js';

export interface AdminTokenPayload {
  role: 'admin';
  email: string;
}

export interface AuthenticatedAdminRequest extends Request {
  admin?: AdminTokenPayload;
}

/** Verify the Supabase access token and enforce a server-owned email allowlist. */
export async function requireAdmin(req: AuthenticatedAdminRequest, res: Response, next: NextFunction): Promise<void> {
  const token = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice('Bearer '.length)
    : null;
  if (!token) {
    res.status(401).json({ success: false, error: 'Sesi admin diperlukan.', code: 'UNAUTHORIZED_ADMIN' });
    return;
  }

  const supabase = getSupabaseClient();
  if (!supabase || CONFIG.ADMIN_EMAILS.length === 0) {
    res.status(503).json({ success: false, error: 'Autorisasi admin belum dikonfigurasi.' });
    return;
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);
    const email = data.user?.email?.trim().toLowerCase();
    if (error || !email) {
      res.status(401).json({ success: false, error: 'Sesi login tidak valid atau sudah berakhir.', code: 'INVALID_TOKEN' });
      return;
    }
    if (!CONFIG.ADMIN_EMAILS.includes(email)) {
      res.status(403).json({ success: false, error: 'Akun ini tidak memiliki akses admin.', code: 'FORBIDDEN' });
      return;
    }
    req.admin = { role: 'admin', email };
    next();
  } catch {
    res.status(401).json({ success: false, error: 'Sesi login tidak dapat diverifikasi.', code: 'INVALID_TOKEN' });
  }
}

export interface AuditLogPayload {
  message: string;
  role?: string;
  identifier?: string;
  target?: string;
  status?: 'SUCCESS' | 'FAILED' | 'INFO';
  device?: string;
}

export function recordAuditLog(userName: string, action: string, entityType: string, details: string | AuditLogPayload): void {
  try {
    const detailString = typeof details === 'string' ? details : JSON.stringify(details);
    void dbService.admin.recordAuditLog(userName, action, entityType, detailString);
    broadcastSync('logs', 'CREATE', { userName, action, entityType });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}
