/** In-memory bearer-token mirror used by the Express API wrapper.
 * Supabase Auth owns persistence, refresh, and expiration of the actual session.
 */

let memoryAdminToken: string | null = null;

export function setAdminApiToken(token: string | null): void {
  memoryAdminToken = token;
}

export function getAdminApiToken(): string | null {
  return memoryAdminToken;
}

export function clearAdminMemorySession(): void {
  memoryAdminToken = null;
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem('x_icp_admin_token');
    localStorage.removeItem('x_icp_admin_token');
    localStorage.removeItem('admin_session');
  } catch {
    // Ignore storage access errors (private mode, etc.)
  }
}
