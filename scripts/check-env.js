#!/usr/bin/env node
/**
 * Pre-build environment variable guard.
 * Run via: node scripts/check-env.js
 * Called automatically before `vite build` via the vercel:build script.
 *
 * Add any required VITE_ variable names to REQUIRED below.
 */

const REQUIRED = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
];

const missing = REQUIRED.filter((key) => !process.env[key]?.trim());

if (missing.length > 0) {
  console.error('\n❌  Missing required environment variables for build:\n');
  missing.forEach((key) => console.error(`   • ${key}`));
  console.error(
    '\nSet these in your Vercel project → Settings → Environment Variables.\n'
  );
  process.exit(1);
}

console.log('✅  All required environment variables are present.\n');
