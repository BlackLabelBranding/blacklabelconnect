import { createContext, useContext } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabase as productionClient, supabaseConfigError } from './supabase';
import { reviewBackendConfig } from '../auth/review-config';
export type Backend = { client: SupabaseClient | null; review: boolean; configError: string | null };
export const liveBackend: Backend = { client: productionClient, review: false, configError: supabaseConfigError };
const config = reviewBackendConfig(process.env.EXPO_PUBLIC_REVIEW_SUPABASE_URL, process.env.EXPO_PUBLIC_REVIEW_SUPABASE_PUBLISHABLE_KEY);
export const reviewAvailable = config !== null;
export function makeReviewBackend(): Backend {
  if (!config) return { client: null, review: true, configError: 'Review workspace is unavailable.' };
  return { client: createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' },
    global: { headers: { 'x-client-info': 'blacklabel-connect-review@1.0.0' } }
  }), review: true, configError: null };
}
export const BackendContext = createContext<Backend>(liveBackend);
export function useBackend() { return useContext(BackendContext); }
