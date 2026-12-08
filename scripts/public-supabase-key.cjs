function assertPublicSupabaseKey(value, variable) {
  if (!value || /^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) return;

  try {
    if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)) {
      const [, payload] = value.split('.');
      if (JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role === 'anon') return;
    }
  } catch {
    // Build errors must never contain the configured value.
  }
  throw new Error(variable + ' must contain a Supabase publishable key or a legacy anon key.');
}

module.exports = { assertPublicSupabaseKey };
