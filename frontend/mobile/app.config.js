const { assertPublicSupabaseKey } = require('../../scripts/public-supabase-key.cjs');

module.exports = ({ config }) => {
  assertPublicSupabaseKey(process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  return config;
};
