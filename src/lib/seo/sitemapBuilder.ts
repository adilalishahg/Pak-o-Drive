/**
 * Segmented XML Sitemap Builder for Pakodrive.
 * Generates:
 * - /sitemap.xml (sitemap index)
 * - /sitemap-pages.xml
 * - /sitemap-categories.xml
 * - /sitemap-products.xml (with Google Image sitemap entries)
 * - /sitemap-blog.xml
 *
 * Guarantees:
 * - Only canonical, published, indexable URLs
 * - Real lastmod dates (no artificial daily Date.now() bumps on static pages)
 * - Excludes admin, checkout, cart, account, search, draft, archived, and noindex URLs
 */

import dbConnect from '@/lib/mongodb';
import Product from '@/models/Product';
import Category from '@/models/Category';
import BlogPost from '@/models/BlogPost';
import { escapeXml, resolveCanonicalBaseUrl, toAbsoluteUrl } from './config';

function wrapUrlSet(entries: string[], includeImages: boolean = false): string {
  const imageNs = includeImages ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${imageNs}>
${entries.join('\n')}
</urlset>`;
}

function buildUrlEntry(opts: {
  loc: string;
  lastmod?: string | Date;
  changefreq?: 'daily' | 'weekly' | 'monthly';
  priority?: string;
  images?: Array<{ loc: string; title?: string }>;
}): string {
  const mod = opts.lastmod ? new Date(opts.lastmod).toISOString() : undefined;
  const imgXml = (opts.images || [])
    .filter((img) => img.loc)
    .map(
      (img) => `    <image:image>
      <image:loc>${escapeXml(img.loc)}</image:loc>${img.title ? `\n      <image:title>${escapeXml(img.title)}</image:title>` : ''}
    </image:image>`
    )
    .join('\n');

  return `  <url>
    <loc>${escapeXml(opts.loc)}</loc>${mod ? `\n    <lastmod>${mod}</lastmod>` : ''}${opts.changefreq ? `\n    <changefreq>${opts.changefreq}</changefreq>` : ''}${opts.priority ? `\n    <priority>${opts.priority}</priority>` : ''}${imgXml ? `\n${imgXml}` : ''}
  </url>`;
}

export async function buildSitemapIndexXml(): Promise<string> {
  // The index only points to fixed child maps. It must be available even
  // during a cold start or a temporary database outage. Child maps retain
  // real item lastmod values; an index lastmod is optional.
  const baseUrl = resolveCanonicalBaseUrl();
  const paths = ['/sitemap-pages.xml', '/sitemap-categories.xml', '/sitemap-products.xml', '/sitemap-blog.xml'];
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map(path => `  <sitemap><loc>${escapeXml(baseUrl + path)}</loc></sitemap>`).join('\n')}
</sitemapindex>`;
}

export async function buildPagesSitemapXml(): Promise<string> {
  const baseUrl = resolveCanonicalBaseUrl();
  // Real stable paths — omit fake daily lastmod timestamps
  const pages = [
    { path: '', changefreq: 'weekly' as const, priority: '1.0' },
    { path: '/shop', changefreq: 'daily' as const, priority: '0.9' },
    { path: '/car-accessories-rawalpindi-islamabad', changefreq: 'weekly' as const, priority: '0.8' },
    { path: '/blog', changefreq: 'weekly' as const, priority: '0.8' },
    { path: '/auto', changefreq: 'weekly' as const, priority: '0.8' },
    { path: '/general', changefreq: 'weekly' as const, priority: '0.7' },
    { path: '/about', changefreq: 'monthly' as const, priority: '0.6' },
    { path: '/contact', changefreq: 'monthly' as const, priority: '0.6' },
    { path: '/shipping-policy', changefreq: 'monthly' as const, priority: '0.4' },
    { path: '/return-policy', changefreq: 'monthly' as const, priority: '0.4' },
    { path: '/privacy-policy', changefreq: 'monthly' as const, priority: '0.3' },
    { path: '/terms', changefreq: 'monthly' as const, priority: '0.3' },
  ];

  return wrapUrlSet(
    pages.map((p) =>
      buildUrlEntry({
        loc: `${baseUrl}${p.path}`,
        changefreq: p.changefreq,
        priority: p.priority,
      })
    )
  );
}

export async function buildProductsSitemapXml(): Promise<string> {
  await dbConnect();
  const baseUrl = resolveCanonicalBaseUrl();

  const products = await Product.find(
    {
      status: { $nin: ['draft', 'archived'] },
      seoNoIndex: { $ne: true },
    },
    '_id slug name image images imageAlts updatedAt'
  )
    .sort({ updatedAt: -1 })
    .lean();

  const entries = (products as any[]).map((p) => {
    const slug = p.slug || String(p._id);
    const rawImages = [p.image, ...(Array.isArray(p.images) ? p.images : [])].filter(Boolean);
    const uniqueImages = Array.from(new Set(rawImages.map((img: string) => toAbsoluteUrl(img, baseUrl)))).filter(Boolean) as string[];
    const alts = Array.isArray(p.imageAlts) ? p.imageAlts : [];

    return buildUrlEntry({
      loc: `${baseUrl}/product/${slug}`,
      lastmod: p.updatedAt,
      changefreq: 'weekly',
      priority: '0.9',
      images: uniqueImages.slice(0, 5).map((img, i) => ({
        loc: img,
        title: alts[i] || p.name,
      })),
    });
  });

  return wrapUrlSet(entries, true);
}

export async function buildCategoriesSitemapXml(): Promise<string> {
  await dbConnect();
  const baseUrl = resolveCanonicalBaseUrl();

  const [categories, activeProducts] = await Promise.all([
    Category.find({ isActive: { $ne: false }, seoNoIndex: { $ne: true } }, 'slug name image updatedAt').lean(),
    Product.find(
      { status: { $nin: ['draft', 'archived'] }, seoNoIndex: { $ne: true } },
      'category subcategory'
    ).lean(),
  ]);

  // Only include non-empty categories (avoid thin empty pages in sitemap)
  const populatedSlugs = new Set<string>();
  for (const p of activeProducts as any[]) {
    if (p.category) {
      populatedSlugs.add(String(p.category).toLowerCase());
      populatedSlugs.add(String(p.category).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
    }
    if (p.subcategory) {
      populatedSlugs.add(String(p.subcategory).toLowerCase());
      populatedSlugs.add(String(p.subcategory).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
    }
  }

  const entries = (categories as any[])
    .filter((c) => {
      const slug = String(c.slug || '').toLowerCase();
      const name = String(c.name || '').toLowerCase();
      return populatedSlugs.has(slug) || populatedSlugs.has(name);
    })
    .map((c) =>
      buildUrlEntry({
        loc: `${baseUrl}/category/${c.slug}`,
        lastmod: c.updatedAt,
        changefreq: 'weekly',
        priority: '0.85',
      })
    );

  return wrapUrlSet(entries);
}

export async function buildBlogSitemapXml(): Promise<string> {
  await dbConnect();
  const baseUrl = resolveCanonicalBaseUrl();

  const posts = await BlogPost.find(
    { isPublished: true },
    'slug hub updatedAt'
  )
    .sort({ updatedAt: -1 })
    .lean();

  const entries = (posts as any[]).map((post) => {
    const hubPrefix = post.hub === 'general' ? 'general' : 'auto';
    return buildUrlEntry({
      loc: `${baseUrl}/${hubPrefix}/${post.slug}`,
      lastmod: post.updatedAt,
      changefreq: 'weekly',
      priority: '0.7',
    });
  });

  return wrapUrlSet(entries);
}
