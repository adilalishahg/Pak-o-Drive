import { MetadataRoute } from 'next';
import { resolveCanonicalBaseUrl } from '@/lib/seo/config';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = resolveCanonicalBaseUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/og/'],
        disallow: [
          '/admin',
          '/admin/*',
          '/api',
          '/api/*',
          '/checkout',
          '/checkout/*',
          '/cart',
          '/cart/*',
          '/wishlist',
          '/wishlist/*',
          '/order-confirmation',
          '/order-confirmation/*',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
