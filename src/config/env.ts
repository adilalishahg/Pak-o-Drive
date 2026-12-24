/**
 * Safe environment variable catalog & validation helper.
 * Never logs, prints, or returns actual secret values.
 */

export const REQUIRED_SERVER_ENV_VARS = [
  'MONGODB_URI',
  'ADMIN_USERNAME',
  'ADMIN_PASSWORD',
  'ADMIN_SESSION_SECRET',
  'CRON_SECRET',
] as const;

export const OPTIONAL_SERVER_ENV_VARS = [
  'DISABLE_CRON_JOBS',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
  'RESEND_API_KEY',
  'RESEND_FROM_EMAIL',
  'POSTEX_API_TOKEN',
  'TRAX_API_KEY',
  'GEMINI_API_KEY',
  'GROQ_API_KEY',
  'HUGGINGFACE_API_KEY',
  'LINKEDIN_CLIENT_ID',
  'LINKEDIN_CLIENT_SECRET',
  'INSTAGRAM_APP_ID',
  'INSTAGRAM_APP_SECRET',
  'INSTAGRAM_ACCOUNT_ID',
  'INSTAGRAM_ACCESS_TOKEN',
  'BUFFER_ACCESS_TOKEN',
  'BUFFER_TIKTOK_CHANNEL_ID',
  'META_PIXEL_ID',
  'META_CAPI_ACCESS_TOKEN',
  'TIKTOK_PIXEL_ID',
  'TIKTOK_CAPI_ACCESS_TOKEN',
  'GOOGLE_MAPS_API_KEY',
] as const;

export const PUBLIC_ENV_VARS = [
  'NEXT_PUBLIC_SITE_URL',
  'NEXT_PUBLIC_WHATSAPP_NUMBER',
  'NEXT_PUBLIC_META_PIXEL_ID',
  'NEXT_PUBLIC_TIKTOK_PIXEL_ID',
] as const;

export interface EnvAuditResult {
  missingRequired: string[];
  weakSecrets: string[];
  configuredOptionalCount: number;
}

/**
 * Checks presence and minimum strength of server env vars WITHOUT exposing any values.
 */
export function auditServerEnv(env: NodeJS.ProcessEnv = process.env): EnvAuditResult {
  const missingRequired: string[] = [];
  const weakSecrets: string[] = [];

  for (const key of REQUIRED_SERVER_ENV_VARS) {
    const val = env[key]?.trim();
    if (!val) {
      missingRequired.push(key);
    }
  }

  const sessionSecret = env.ADMIN_SESSION_SECRET?.trim();
  if (sessionSecret && sessionSecret.length < 16) {
    weakSecrets.push('ADMIN_SESSION_SECRET');
  }
  const cronSecret = env.CRON_SECRET?.trim();
  if (cronSecret && cronSecret.length < 16) {
    weakSecrets.push('CRON_SECRET');
  }
  const adminPassword = env.ADMIN_PASSWORD?.trim();
  if (adminPassword && adminPassword.length < 12) {
    weakSecrets.push('ADMIN_PASSWORD');
  }

  let configuredOptionalCount = 0;
  for (const key of OPTIONAL_SERVER_ENV_VARS) {
    if (env[key]?.trim()) configuredOptionalCount++;
  }

  return { missingRequired, weakSecrets, configuredOptionalCount };
}
