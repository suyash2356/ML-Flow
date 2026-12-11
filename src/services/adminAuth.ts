import { requireSupabase } from './supabase';

export interface AdminAuthCheckResult {
  isAdmin: boolean;
  missingRpc?: boolean;
  error?: string;
}

/**
 * Verifies administrator membership via the secure database RPC `public.is_mlflow_admin()`.
 * Never queries `private.admin_users` directly from the browser.
 */
export async function verifyAdminMembership(): Promise<AdminAuthCheckResult> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('is_mlflow_admin');

  if (error) {
    const msg = error.message || '';
    if (
      error.code === '42883' ||
      msg.toLowerCase().includes('could not find the function') ||
      msg.toLowerCase().includes('does not exist')
    ) {
      return {
        isAdmin: false,
        missingRpc: true,
        error:
          'Database authorization function `public.is_mlflow_admin()` was not found.',
      };
    }
    return { isAdmin: false, error: msg || 'Unable to verify administrator privileges.' };
  }

  return { isAdmin: Boolean(data) };
}
