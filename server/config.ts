import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const projectRoot = process.cwd();

const nodeEnv = process.env.NODE_ENV || 'development';
if (nodeEnv === 'production' && (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY)) {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production.');
}

export const CONFIG = {
  PORT: parseInt(process.env.PORT || '5000', 10),
  ADMIN_INITIAL_PASSWORD: process.env.ADMIN_INITIAL_PASSWORD || '',
  ADMIN_EMAILS: (process.env.ADMIN_EMAILS || '').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean),
  NODE_ENV: nodeEnv,
  DB_PATH: process.env.DB_PATH || path.join(projectRoot, 'server', 'data', 'database.sqlite'),
  PUBLIC_DIR: path.join(projectRoot, 'public'),
  FOTO_ANGGOTA_DIR: path.join(projectRoot, 'public', 'foto-anggota'),
  SUPABASE_URL: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '',
  SUPABASE_ANON_KEY: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || '',
  CORS_ORIGINS: (process.env.CORS_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean),
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  STORAGE_BUCKET: process.env.SUPABASE_STORAGE_BUCKET || 'uploads',
  get IS_SUPABASE_CONFIGURED(): boolean {
    return Boolean(this.SUPABASE_URL && this.SUPABASE_SERVICE_ROLE_KEY);
  },
};

