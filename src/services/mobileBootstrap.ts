import { adaptMobileBootstrap } from '../bootstrap';
import type { MobileBootstrap } from '../contracts/bootstrap';
import type { SupabaseClient } from '@supabase/supabase-js';

export async function fetchMobileBootstrap(supabase: SupabaseClient | null): Promise<MobileBootstrap> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { data, error } = await supabase.rpc('mobile_bootstrap');
  if (error) {
    throw new Error(error.message);
  }

  return adaptMobileBootstrap(data);
}
