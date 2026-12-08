import { defineConfig, loadEnv } from 'vite';
import security from '../../scripts/public-supabase-key.cjs';

function connectionOrigin(value: string | undefined, name: string) {
  if (!value) return [];
  try {
    const url = new URL(value);
    if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password) return [url.origin];
  } catch {
    // Configuration errors describe the field without printing its value.
  }
  throw new Error(name + ' must be an absolute HTTP or HTTPS URL without credentials.');
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd());
  security.assertPublicSupabaseKey(env.VITE_SUPABASE_PUBLISHABLE_KEY, 'VITE_SUPABASE_PUBLISHABLE_KEY');
  const connections = new Set([
    ...connectionOrigin(env.VITE_SUPABASE_URL, 'VITE_SUPABASE_URL'),
    ...connectionOrigin(env.VITE_MARKETPLACE_API_URL, 'VITE_MARKETPLACE_API_URL'),
  ]);
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    ["connect-src 'self'", ...connections].join(' '),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
  return {
    server: { proxy: { '/v1/marketplace': 'http://127.0.0.1:8100' } },
    plugins: command === 'build' ? [{
      name: 'saudamart-content-security-policy',
      transformIndexHtml: () => [{
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-pre',
      }],
    }] : [],
  };
});
