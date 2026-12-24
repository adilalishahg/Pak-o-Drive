/**
 * Global isolated test environment setup.
 * Guarantees tests NEVER connect to production MongoDB, send real WhatsApp/emails,
 * call live courier APIs, run cron jobs, or invoke paid AI/marketing services.
 */

// Enforce safe dummy environment flags BEFORE any module loads
Object.assign(process.env, {
  NODE_ENV: 'test',
  DISABLE_CRON_JOBS: 'true',
  MONGODB_URI: 'mongodb://127.0.0.1:27099/pakodrive_test_blocked_default',
  ADMIN_USERNAME: 'test_admin',
  ADMIN_PASSWORD: 'test_admin_password_only_for_vitest',
  ADMIN_SESSION_SECRET: 'test_session_secret_at_least_32_characters_long_0123456789',
  CRON_SECRET: 'test_cron_secret_only_for_vitest_0123456789',
  NEXT_PUBLIC_SITE_URL: 'https://www.pakodrive.pk',
  // Explicitly clear external integration credentials in test environment
  POSTEX_API_TOKEN: '',
  TRAX_API_KEY: '',
  RESEND_API_KEY: '',
  CLOUDINARY_CLOUD_NAME: '',
  CLOUDINARY_API_KEY: '',
  CLOUDINARY_API_SECRET: '',
  GEMINI_API_KEY: '',
  GROQ_API_KEY: '',
  HUGGINGFACE_API_KEY: '',
  META_CAPI_ACCESS_TOKEN: '',
  TIKTOK_CAPI_ACCESS_TOKEN: '',
});
