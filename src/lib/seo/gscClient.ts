/**
 * Optional Google Search Console connection status checker.
 * NEVER fabricates impressions, clicks, CTR, position, or indexing status.
 */

export interface GscStatus {
  connected: boolean;
  siteUrl: string | null;
  message: string;
}

export function getGscConnectionStatus(): GscStatus {
  const email = process.env.GOOGLE_GSC_CLIENT_EMAIL?.trim();
  const key = process.env.GOOGLE_GSC_PRIVATE_KEY?.trim();
  const siteUrl = process.env.GOOGLE_GSC_SITE_URL?.trim();

  if (email && key && siteUrl) {
    return {
      connected: true,
      siteUrl,
      message: 'Google Search Console service account credentials detected.',
    };
  }

  return {
    connected: false,
    siteUrl: null,
    message:
      'Not connected. Configure GOOGLE_GSC_CLIENT_EMAIL, GOOGLE_GSC_PRIVATE_KEY, and GOOGLE_GSC_SITE_URL on the server to display real Search Console metrics.',
  };
}
