import type { NextConfig } from "next";

const limitedBuild = process.env.PAK_LOW_MEMORY === '1';

const nextConfig: NextConfig = {
  reactCompiler: !limitedBuild,
  compress: true,
  poweredByHeader: false,
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  serverExternalPackages: [
    '@whiskeysockets/baileys',
    'pino',
    'qrcode',
    'jimp',
    'sharp',
    '@resvg/resvg-js',
  ],
  experimental: {
    ...(limitedBuild ? { cpus: 1, webpackMemoryOptimizations: true, webpackBuildWorker: true } : {}),
    inlineCss: false,
    optimizePackageImports: ['canvas-confetti', 'lucide-react', 'recharts', 'bootstrap-icons'],
  },
  outputFileTracingIncludes: {
    '/api/**/*': ['./src/lib/fonts/**/*', './fonts/**/*'],
  },
  outputFileTracingExcludes: {
    '*': [
      'node_modules/@swc/core-linux-x64-gnu',
      'node_modules/@swc/core-linux-x64-musl',
      'node_modules/esbuild-linux-64',
      'public/img/viral-reels/**/*',
      'public/audio/**/*',
      'public/example/**/*',
      'public/carousel-renders/**/*',
      'public/product-imports/**/*',
      'public/slides-preview/**/*',
      'public/*.mp4',
      'public/viral-preview-*.mp4',
      'public/test-*.mp4',
      'desktop/**/*',
      'scripts/**/*',
      'theme1/**/*',
      '_template_backup/**/*',
      'admin_UI/**/*',
      '*.zip',
    ],
  },
  turbopack: {
    resolveAlias: {
      'core-js/stable': { browser: './src/lib/empty-polyfills.js' },
      'core-js/features': { browser: './src/lib/empty-polyfills.js' },
      'regenerator-runtime/runtime': { browser: './src/lib/empty-polyfills.js' },
    },
  },
  images: {
    // Avoid EACCES writes to read-only .next/cache/images on Appwrite SSR and double-processing
    // (Cloudinary already delivers optimized WebP/AVIF via URL transformations).
    unoptimized: true,
    formats: ["image/avif", "image/webp"],
    deviceSizes: [390, 640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
    minimumCacheTTL: 31536000, // Cache on CDN edge for 1 year
    dangerouslyAllowSVG: false,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "plus.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.unsplash.com",
        pathname: "/**",
      },
    ],
  },
  async headers() {
    const isProd = process.env.NODE_ENV === 'production';
    const cspDirectives = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com https://cdn.jsdelivr.net https://ssl.gstatic.com https://trends.google.com https://unpkg.com https://connect.facebook.net https://*.facebook.com https://*.facebook.net https://analytics.tiktok.com https://*.tiktok.com https://*.posthog.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com https://ssl.gstatic.com https://trends.google.com",
      "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com data:",
      "img-src 'self' data: https://res.cloudinary.com https://images.unsplash.com https://plus.unsplash.com https://*.unsplash.com https://ssl.gstatic.com https://trends.google.com https://unpkg.com https://a.basemaps.cartocdn.com https://b.basemaps.cartocdn.com https://c.basemaps.cartocdn.com https://d.basemaps.cartocdn.com https://www.facebook.com https://*.facebook.com https://*.facebook.net https://analytics.tiktok.com https://*.tiktok.com",
      "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://trends.google.com https://ssl.gstatic.com https://*.posthog.com https://analytics.tiktok.com https://*.tiktok.com https://connect.facebook.net https://www.facebook.com https://*.facebook.com https://*.facebook.net",
      "frame-src 'self' https://trends.google.com",
      ...(isProd ? ['upgrade-insecure-requests'] : []),
    ];

    return [
      {
        source: "/:path*",
        headers: [
          ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), payment=(self), usb=()" },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
          {
            key: "Content-Security-Policy",
            value: cspDirectives.join('; '),
          },
        ],
      },
      {
        source: "/img/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=2592000, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, private",
          },
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/static/media/:path*',
        destination: '/_next/static/media/:path*',
      },
    ];
  },
};

export default nextConfig;
