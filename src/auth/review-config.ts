import { BLACK_LABEL_AUTH_HOST } from './config.ts';
export const APP_REVIEW_EMAIL = 'appreview@blacklabel1.com';
export function isReviewEmail(email: string) {
  return email.trim().toLowerCase() === APP_REVIEW_EMAIL;
}
export function reviewBackendConfig(url?: string, key?: string) {
  if (!url || !key) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:' || parsed.hostname === BLACK_LABEL_AUTH_HOST ||
        parsed.hostname === 'kilmhwlsqgjxjhvsweqb.supabase.co' ||
        !/^[a-z0-9]{20}\.supabase\.co$/.test(parsed.hostname) ||
        parsed.port || parsed.username || parsed.password || parsed.pathname !== '/' ||
        parsed.search || parsed.hash || !key.trim().startsWith('sb_publishable_')) return null;
    return { url: parsed.origin, key: key.trim() };
  } catch { return null; }
}
