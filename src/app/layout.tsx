import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import localFont from 'next/font/local';
import './bootstrap.min.css';
import '@fortawesome/fontawesome-free/css/all.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import './style.css';
import './globals.css';
import { CartProvider } from '../context/CartContext';
import { LayoutWrapper } from '../components/layout/LayoutWrapper';
import type { Viewport } from 'next';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};

const inter = localFont({
  src: [
    { path: '../lib/fonts/Inter-Regular.ttf', weight: '300 500', style: 'normal' },
    { path: '../lib/fonts/Inter-Bold.ttf', weight: '600 800', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-inter',
  fallback: ['system-ui', '-apple-system', 'sans-serif'],
});
import AnalyticsTracker from '../components/common/AnalyticsTracker';
import { DynamicThemeProvider } from '../components/common/DynamicThemeProvider';
import { SiteInfoProvider } from '../components/common/SiteInfoProvider';
import { WebVitals } from '../components/common/WebVitals';
import LiveSalesNotification from '../components/common/LiveSalesNotification';
import { getCachedSiteInfo, getCachedSiteSettings } from '../lib/cache';
import {
  BRAND_NAME,
  CANONICAL_SITE_URL,
  DEFAULT_HOME_DESCRIPTION,
  DEFAULT_HOME_TITLE,
  resolveCanonicalBaseUrl,
  toAbsoluteUrl,
} from '../lib/seo/config';
import { buildOrganizationJsonLd, buildWebSiteJsonLd } from '../lib/seo/structuredData';

const SITE_URL = CANONICAL_SITE_URL;
const SITE_NAME = BRAND_NAME;

export async function generateMetadata(): Promise<Metadata> {
  const activeSiteUrl = resolveCanonicalBaseUrl();
  const siteName = SITE_NAME;
  const defaultTitle = DEFAULT_HOME_TITLE;
  const description = DEFAULT_HOME_DESCRIPTION;
  let ogImageUrl = `${activeSiteUrl}/icon-192x192.png`;

  try {
    const info = await getCachedSiteInfo();
    if (info?.logoImage && !info.logoImage.toLowerCase().endsWith('.svg') && !info.logoImage.includes('carousel')) {
      ogImageUrl = toAbsoluteUrl(info.logoImage, activeSiteUrl);
    }
  } catch (err) {
    console.error('Error generating dynamic layout metadata:', err);
  }

  const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();

  return {
    metadataBase: new URL(activeSiteUrl),
    title: {
      default: defaultTitle,
      template: `%s | ${siteName}`,
    },
    description,
    authors: [{ name: siteName, url: activeSiteUrl }],
    creator: siteName,
    publisher: siteName,
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, 'max-image-preview': 'large' },
    },
    openGraph: {
      type: 'website',
      locale: 'en_PK',
      url: activeSiteUrl,
      siteName: siteName,
      title: defaultTitle,
      description,
      images: [
        {
          url: ogImageUrl,
          secureUrl: ogImageUrl,
          width: 1200,
          height: 630,
          alt: siteName,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: defaultTitle,
      description,
      images: [ogImageUrl],
    },
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: '48x48' },
        { url: '/icon-48x48.png', sizes: '48x48', type: 'image/png' },
        { url: '/icon-96x96.png', sizes: '96x96', type: 'image/png' },
        { url: '/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      ],
      shortcut: '/favicon.ico',
      apple: [
        { url: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
      ],
    },
    ...(googleVerification ? { verification: { google: googleVerification } } : {}),
    other: {
      'geo.region': 'PK',
      'geo.placename': 'Pakistan',
    },
  };
}


import { WishlistProvider } from '../context/WishlistContext';

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Note: Admin vs public shell separation is handled in client LayoutWrapper via usePathname()
  // so RootLayout stays free of request headers() and allows full SSG/ISR CDN caching.

  // Pre-fetch site settings and site info directly from MongoDB during SSR/ISR
  let initialTheme = null;
  let initialSiteInfo = null;
  let siteName = SITE_NAME;
  let siteUrl = SITE_URL;
  let sitePhone = '03185205667';
  let siteAddress = 'Main Muslim Town, Sadiqabad';
  let siteCity = 'Rawalpindi';
  let siteCountry = 'PK';
  let siteWhatsapp = 'https://wa.me/923185205667';

  try {
    const [settings, info] = await Promise.all([
      getCachedSiteSettings(),
      getCachedSiteInfo()
    ]);

    if (settings) {
      initialTheme = settings;
    }

    if (info) {
      initialSiteInfo = info;
      if (info.siteName) siteName = info.siteName as string;
      if (info.website) {
        let ws = (info.website as string).trim();
        if (ws.includes('pakodrive.com') && !ws.includes('pakodrive.pk')) {
          ws = 'https://www.pakodrive.pk';
        }
        siteUrl = ws.startsWith('http') ? ws : `https://${ws}`;
      }
      if (info.phone) sitePhone = info.phone as string;
      if (info.address) siteAddress = info.address as string;
      if (info.city) siteCity = info.city as string;
      if (info.country) {
        const c = info.country as string;
        siteCountry = c === 'Pakistan' ? 'PK' : c;
      }
      if (info.whatsapp) {
        const wa = info.whatsapp as string;
        siteWhatsapp = wa.startsWith('http')
          ? wa
          : `https://wa.me/${wa.replace(/[+\s-]/g, '')}`;
      }
    }
  } catch (err) {
    console.error('Failed to prefetch site settings or info during RootLayout SSR:', err);
  }

  const organizationSchema = buildOrganizationJsonLd(initialSiteInfo);
  const webSiteSchema = buildWebSiteJsonLd();
  return (
    <html lang="en" prefix="og: https://ogp.me/ns#" className={inter.variable} data-scroll-behavior="smooth">
      <head>
        {/* Preconnect to external image & font domains */}
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://res.cloudinary.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://pagead2.googlesyndication.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://unpkg.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <link rel="dns-prefetch" href="https://pagead2.googlesyndication.com" />

        {/* Google AdSense Auto Ads & Verification Script */}
        {process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID && (
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID}`}
            crossOrigin="anonymous"
          />
        )}

        {/* React Scan: Real-time component re-render performance visualizer (Dev only) */}
        {process.env.NODE_ENV === 'development' && (
          <script
            crossOrigin="anonymous"
            src="https://unpkg.com/react-scan/dist/auto.global.js"
            async
          />
        )}

        {/* Dynamic Icon Library Support (Material, Remix, Phosphor) */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/icon?family=Material+Icons+Round" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/remixicon@4.2.0/fonts/remixicon.css" />
        <link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.0.3/src/regular/style.css" />
        <link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.0.3/src/fill/style.css" />
        {/* JSON-LD Structured Data */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(webSiteSchema) }}
        />
        {/* Disable automatic browser scroll restoration to prevent bottom-of-page flashes on route change */}
        <script
          dangerouslySetInnerHTML={{
            __html: `if(typeof window!=='undefined'&&'scrollRestoration' in history){history.scrollRestoration='manual';}`,
          }}
        />
      </head>
      <body suppressHydrationWarning>
        <DynamicThemeProvider initialTheme={initialTheme}>
          <SiteInfoProvider initialInfo={initialSiteInfo}>
            <WishlistProvider>
              <CartProvider>
                <AnalyticsTracker />
                <WebVitals />
                <LayoutWrapper>
                  {children}
                </LayoutWrapper>
                <LiveSalesNotification />
                {process.env.NODE_ENV === 'production' && (
                  <>
                    <Analytics />
                    <SpeedInsights />
                  </>
                )}
              </CartProvider>
            </WishlistProvider>
          </SiteInfoProvider>
        </DynamicThemeProvider>
      </body>
    </html>
  );
}
