import React from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import { OptimizedImage } from '@/components/common/OptimizedImage';
import { categoryGuideCriteria } from '@/lib/shoppingRelevance';
import { LOCAL_CATEGORY_CONTENT } from '@/lib/seo/localCategoryContent';
import Link from 'next/link';
import dbConnect from '@/lib/mongodb';
import Category from '@/models/Category';
import Product from '@/models/Product';
import BlogPost from '@/models/BlogPost';
import { IProduct } from '@/types';
import { getCachedSiteInfo } from '@/lib/cache';
import { getAllDescendantSlugs, getCategoryAncestors } from '@/lib/categoryTree';
import {
  BRAND_NAME,
  formatCategoryLabel,
  resolveCanonicalBaseUrl,
  stripBrandSuffix,
  toAbsoluteUrl,
} from '@/lib/seo/config';
import { generateDeterministicCategorySeo } from '@/lib/seo/categoryEngine';
import { buildCollectionPageJsonLd } from '@/lib/seo/structuredData';
import { ScrollToTopOnMount } from '@/components/common/ScrollToTopOnMount';
import { ShoppingBag, Truck, Layers, HelpCircle, BookOpen } from 'lucide-react';

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string; sort?: string; minPrice?: string; maxPrice?: string }>;
}

const PAGE_SIZE = 24;
export const revalidate = 300;

function normalizeWaPhone(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('92')) return digits;
  if (digits.startsWith('0')) return `92${digits.slice(1)}`;
  return digits;
}

async function resolveCategoryMatch(slug: string) {
  await dbConnect();
  const allCategories = await Category.find({ isActive: { $ne: false } }).lean<any[]>();
  const direct = allCategories.find((c) => c.slug === slug);
  if (direct) return { category: direct, allCategories, redirectedFrom: null };

  const prev = allCategories.find(
    (c) => Array.isArray(c.previousSlugs) && c.previousSlugs.includes(slug)
  );
  if (prev) return { category: prev, allCategories, redirectedFrom: slug };

  return { category: null, allCategories, redirectedFrom: null };
}

function buildCategoryProductQuery(category: any | null, slug: string, allCategories: any[]) {
  const descendantSlugs = getAllDescendantSlugs(slug, allCategories);
  const candidateSlugs = Array.from(new Set([slug, ...descendantSlugs]));
  const orClauses: any[] = [
    { category: { $in: candidateSlugs } },
    { subcategory: { $in: candidateSlugs } },
  ];

  const readableName = category?.name || formatCategoryLabel(slug);
  if (readableName) {
    const escaped = readableName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    orClauses.push({ category: new RegExp(`^${escaped}$`, 'i') });
    orClauses.push({ subcategory: new RegExp(`^${escaped}$`, 'i') });
  }

  return {
    status: { $nin: ['draft', 'archived'] },
    seoNoIndex: { $ne: true },
    $or: orClauses,
  };
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const sp = await searchParams;
  const pageNum = Math.max(1, parseInt(sp.page || '1', 10) || 1);
  const hasFilters = Boolean(sp.sort || sp.minPrice || sp.maxPrice);

  const { category, allCategories } = await resolveCategoryMatch(slug);
  const siteUrl = resolveCanonicalBaseUrl();

  const catName = category?.name || formatCategoryLabel(slug);
  const autoSeo = generateDeterministicCategorySeo({
    name: catName,
    slug: category?.slug || slug,
    parentCategory: category?.parentCategory,
  });

  const query = buildCategoryProductQuery(category, category?.slug || slug, allCategories);
  const totalCount = await Product.countDocuments(query);

  const rawTitle = category?.seoTitle?.trim()
    ? stripBrandSuffix(category.seoTitle.trim())
    : autoSeo.seoTitle;
  const title = pageNum > 1 ? `${rawTitle} — Page ${pageNum}` : rawTitle;
  const localName = LOCAL_CATEGORY_CONTENT[category?.slug || slug];
  const description = category?.seoDescription?.trim() || (localName
    ? `Shop ${catName.toLowerCase()} online in Rawalpindi, Islamabad and across Pakistan. Compare current prices, specifications and COD delivery at Pakodrive.`
    : autoSeo.seoDescription);

  const baseCanonical = category?.canonicalUrl?.trim() || `${siteUrl}/category/${category?.slug || slug}`;
  const canonicalUrl = pageNum > 1 ? `${baseCanonical}?page=${pageNum}` : baseCanonical;

  const shouldIndex =
    !hasFilters &&
    totalCount > 0 &&
    !category?.seoNoIndex;

  const ogImage = category?.image
    ? toAbsoluteUrl(category.image, siteUrl)
    : `${siteUrl}/icon-192x192.png`;

  return {
    title,
    description,
    robots: shouldIndex
      ? { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } }
      : { index: false, follow: true },
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${title} | ${BRAND_NAME}`,
      description,
      url: canonicalUrl,
      siteName: BRAND_NAME,
      type: 'website',
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: category?.imageAlt || autoSeo.imageAlt,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | ${BRAND_NAME}`,
      description,
      images: [ogImage],
    },
  };
}

export default async function CategoryProgrammaticPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const sp = await searchParams;
  const pageNum = Math.max(1, parseInt(sp.page || '1', 10) || 1);
  const sortParam = sp.sort || '';

  const { category, allCategories, redirectedFrom } = await resolveCategoryMatch(slug);
  if (redirectedFrom && category?.slug) {
    permanentRedirect(`/category/${category.slug}`);
  }

  const catSlug = category?.slug || slug;
  const localContent = LOCAL_CATEGORY_CONTENT[catSlug];
  const catName = category?.name || formatCategoryLabel(slug);
  const autoSeo = generateDeterministicCategorySeo({
    name: catName,
    slug: catSlug,
    parentCategory: category?.parentCategory,
  });

  const query = buildCategoryProductQuery(category, catSlug, allCategories);
  const sortOrder: Record<string, 1 | -1> =
    sortParam === 'price-asc'
      ? { price: 1, _id: -1 }
      : sortParam === 'price-desc'
        ? { price: -1, _id: -1 }
        : { isTopSelling: -1, isFeatured: -1, createdAt: -1 };

  const guideCriteria = categoryGuideCriteria(catSlug, catName);
  const [totalProducts, products, siteInfo, relatedGuides] = await Promise.all([
    Product.countDocuments(query),
    Product.find(query)
      .sort(sortOrder)
      .skip((pageNum - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean<IProduct[]>(),
    getCachedSiteInfo(),
    guideCriteria ? BlogPost.find({ isPublished: true, ...guideCriteria })
      .sort({ publishedAt: -1 })
      .limit(4)
      .select('title slug hub excerpt')
      .lean<any[]>() : Promise.resolve([]),
  ]);

  if (!category && totalProducts === 0) {
    return notFound();
  }

  const totalPages = Math.max(1, Math.ceil(totalProducts / PAGE_SIZE));
  const siteUrl = resolveCanonicalBaseUrl();
  const ancestors = getCategoryAncestors(catSlug, allCategories);
  const childCategories = allCategories.filter(
    (c) => (c.parentCategory || '').toLowerCase() === catSlug.toLowerCase()
  );
  const waDigits = normalizeWaPhone(siteInfo?.whatsapp || siteInfo?.phone);

  const breadcrumbs = [
    { name: 'Home', url: siteUrl },
    { name: 'Shop', url: `${siteUrl}/shop` },
    ...ancestors.map((a: any) => ({
      name: a.name,
      url: `${siteUrl}/category/${a.slug}`,
    })),
  ];
  if (ancestors.length === 0) {
    breadcrumbs.push({ name: catName, url: `${siteUrl}/category/${catSlug}` });
  }

  const categoryDescription = category?.description?.trim() || autoSeo.description;
  const collectionJsonLd = buildCollectionPageJsonLd({
    name: `${catName} — ${BRAND_NAME} Pakistan`,
    description: categoryDescription,
    url: `${siteUrl}/category/${catSlug}${pageNum > 1 ? `?page=${pageNum}` : ''}`,
    products,
    siteUrl,
    breadcrumbs,
  });

  const faqs =
    Array.isArray(category?.faqs) && category.faqs.length > 0
      ? category.faqs
      : [
          {
            question: `Is Cash on Delivery available for ${catName.toLowerCase()} in Pakistan?`,
            answer:
              'Yes. Cash on Delivery is available across Rawalpindi, Islamabad, Lahore, Karachi, Faisalabad, Multan, Peshawar, and other supported cities in Pakistan.',
          },
          {
            question: 'How are shipping charges calculated?',
            answer:
              'Delivery charges are calculated transparently at checkout based on your delivery city and order subtotal.',
          },
        ];

  return (
    <>
      <ScrollToTopOnMount />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd).replace(/</g, '\\u003c') }}
      />

      <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
        {/* Breadcrumb Navigation */}
        <nav
          aria-label="Breadcrumb"
          className="bg-white border-b border-slate-200/80 py-3 px-4 sm:px-6"
        >
          <div className="max-w-7xl mx-auto flex items-center gap-2 text-xs sm:text-sm text-slate-600 overflow-x-auto">
            <Link href="/" className="hover:text-orange-600 transition-colors text-decoration-none">
              Home
            </Link>
            <span>/</span>
            <Link href="/shop" className="hover:text-orange-600 transition-colors text-decoration-none">
              Shop
            </Link>
            {ancestors.slice(0, -1).map((a: any) => (
              <React.Fragment key={a.slug}>
                <span>/</span>
                <Link
                  href={`/category/${a.slug}`} prefetch={false}
                  className="hover:text-orange-600 transition-colors text-decoration-none"
                >
                  {a.name}
                </Link>
              </React.Fragment>
            ))}
            <span>/</span>
            <span className="text-slate-900 font-semibold truncate">{catName}</span>
          </div>
        </nav>

        {/* Hero Section */}
        <header className="bg-slate-900 text-white py-8 sm:py-10 px-4 sm:px-6 border-b border-slate-800">
          <div className="max-w-7xl mx-auto space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-600/20 border border-orange-500/30 text-orange-300 text-xs font-semibold">
              <Layers className="w-3.5 h-3.5" />
              {totalProducts} {totalProducts === 1 ? 'Product' : 'Products'}
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-normal py-0.5 m-0">
              {catName}
            </h1>

            <p className="max-w-3xl text-xs sm:text-sm text-slate-300 leading-relaxed m-0">
              {categoryDescription}
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-slate-200">
              <span className="inline-flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-md border border-white/10">
                <Truck className="w-3.5 h-3.5 text-emerald-400" />
                Cash on Delivery in Pakistan
              </span>
            </div>
          </div>
        </header>

        {/* Subcategories & Sibling Categories Bar */}
        <div className="bg-white border-b border-slate-200/80 py-3 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-x-auto text-xs">
            <span className="font-bold text-slate-400 uppercase flex-shrink-0 text-[11px] tracking-wider">
              {childCategories.length > 0 ? 'Subcategories:' : 'Categories:'}
            </span>
            <Link
              href="/shop"
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex-shrink-0 text-decoration-none"
            >
              All Products
            </Link>
            {(childCategories.length > 0 ? childCategories : allCategories).map((c: any) => {
              const isCurrent = c.slug === catSlug;
              return (
                <Link
                  key={c.slug}
                  href={`/category/${c.slug}`} prefetch={false}
                  className={`px-3 py-1.5 rounded-lg font-semibold flex-shrink-0 text-decoration-none ${
                    isCurrent
                      ? 'bg-orange-600 text-white'
                      : 'bg-slate-100 hover:bg-orange-50 hover:text-orange-600 text-slate-700'
                  }`}
                >
                  {c.name}
                </Link>
              );
            })}
          </div>
        </div>

        {/* Product Grid */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-normal py-0.5 m-0">
              Available {catName}
            </h2>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">Sort:</span>
              <Link
                href={`/category/${catSlug}`} prefetch={false}
                className={`px-2.5 py-1 rounded-md border text-decoration-none ${
                  !sortParam ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                Featured
              </Link>
              <Link
                href={`/category/${catSlug}?sort=price-asc`} prefetch={false}
                className={`px-2.5 py-1 rounded-md border text-decoration-none ${
                  sortParam === 'price-asc' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                Price: Low
              </Link>
              <Link
                href={`/category/${catSlug}?sort=price-desc`} prefetch={false}
                className={`px-2.5 py-1 rounded-md border text-decoration-none ${
                  sortParam === 'price-desc' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                Price: High
              </Link>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center max-w-md mx-auto my-8">
              <ShoppingBag className="w-12 h-12 mx-auto text-slate-300 mb-3" />
              <p className="text-sm font-bold text-slate-800">
                No products are currently listed in {catName}
              </p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Browse our active catalog for available products.
              </p>
              <Link
                href="/shop"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold text-decoration-none"
              >
                Browse All Products
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {products.map((prod) => {
                const img = prod.image || prod.images?.[0] || '/icon-192x192.png';
                const imgAlt = prod.imageAlts?.[0]?.trim() || prod.name;
                const productUrl = `/product/${prod.slug || prod._id}`;
                const discount =
                  prod.originalPrice && prod.originalPrice > prod.price
                    ? Math.round(((prod.originalPrice - prod.price) / prod.originalPrice) * 100)
                    : 0;
                const whatsappMsg = encodeURIComponent(
                  `Assalam-o-Alaikum, I want to order "${prod.name}" (PKR ${prod.price.toLocaleString()}). Please confirm availability and COD delivery.`
                );

                return (
                  <article
                    key={String(prod._id)}
                    className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
                  >
                    <Link
                      href={productUrl} prefetch={false}
                      className="relative w-full aspect-square bg-slate-100 overflow-hidden block"
                    >
                      <OptimizedImage
                        src={img}
                        alt={imgAlt}
                        fill
                        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                        className="object-contain p-2 relative z-10 group-hover:scale-105 transition-transform duration-300"
                      />

                      <div className="absolute top-2 left-2 flex flex-col gap-1 z-20">
                        {discount > 0 && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-600 text-white leading-normal py-0.5">
                            {discount}% OFF
                          </span>
                        )}
                        {prod.stock === 0 && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-800 text-white leading-normal py-0.5">
                            Out of Stock
                          </span>
                        )}
                      </div>
                    </Link>

                    <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between space-y-3">
                      <Link href={productUrl} prefetch={false} className="text-decoration-none">
                        <h3 className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-orange-600 transition-colors line-clamp-2 leading-normal py-0.5 m-0">
                          {prod.name}
                        </h3>
                      </Link>

                      <div className="space-y-2">
                        <div className="flex items-baseline gap-1.5 flex-wrap">
                          <span className="text-sm sm:text-base font-extrabold text-orange-600 leading-normal py-0.5">
                            PKR {prod.price.toLocaleString()}
                          </span>
                          {prod.originalPrice && prod.originalPrice > prod.price && (
                            <span className="text-[11px] text-slate-400 line-through">
                              PKR {prod.originalPrice.toLocaleString()}
                            </span>
                          )}
                        </div>

                        <div className={waDigits ? 'grid grid-cols-2 gap-1.5 pt-1' : 'pt-1'}>
                          <Link
                            href={productUrl} prefetch={false}
                            className="inline-flex items-center justify-center py-1.5 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold text-decoration-none w-full"
                          >
                            View Details
                          </Link>
                          {waDigits && (
                            <a
                              href={`https://wa.me/${waDigits}?text=${whatsappMsg}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold text-decoration-none"
                            >
                              WhatsApp
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Crawlable Pagination */}
          {totalPages > 1 && (
            <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-2 text-xs">
              {pageNum > 1 && (
                <Link
                  href={`/category/${catSlug}${pageNum - 1 > 1 ? `?page=${pageNum - 1}` : ''}`}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-decoration-none hover:border-orange-400"
                >
                  Previous
                </Link>
              )}
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((n) => (
                <Link
                  key={n}
                  href={`/category/${catSlug}${n > 1 ? `?page=${n}` : ''}`}
                  className={`px-3 py-1.5 rounded-lg border text-decoration-none ${
                    n === pageNum
                      ? 'bg-orange-600 text-white border-orange-600 font-bold'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-orange-400'
                  }`}
                >
                  {n}
                </Link>
              ))}
              {pageNum < totalPages && (
                <Link
                  href={`/category/${catSlug}?page=${pageNum + 1}`}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-decoration-none hover:border-orange-400"
                >
                  Next
                </Link>
              )}
            </nav>
          )}

          {/* Local buyers get practical, category-specific advice without duplicate doorway pages. */}
          {localContent && totalProducts > 0 && (
            <section className="mt-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-3" aria-labelledby="local-buying-guidance">
              <h2 id="local-buying-guidance" className="text-xl font-bold text-slate-900 m-0">{localContent.heading}</h2>
              <p className="text-slate-700 m-0">{localContent.body}</p>
              <p className="text-slate-700 m-0">{localContent.tip}</p>
              <p className="text-slate-700 m-0">Free delivery for eligible Rawalpindi and Islamabad addresses under our current checkout terms, with cash on delivery available. <Link href="/car-accessories-rawalpindi-islamabad" className="underline font-semibold">Shop local car accessories in the twin cities</Link> or <Link href="/shipping-policy" className="underline">check delivery information</Link>.</p>
            </section>
          )}

          {/* Related Buying Guides */}
          {relatedGuides.length > 0 && (
            <section className="mt-12 bg-white border border-slate-200/80 rounded-2xl p-6">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2 mb-4 leading-normal py-0.5">
                <BookOpen className="w-5 h-5 text-orange-600" />
                Helpful Guides Related to {catName}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {relatedGuides.map((guide: any) => {
                  const hubPrefix = guide.hub === 'general' ? 'general' : 'auto';
                  return (
                    <Link
                      key={guide.slug}
                      href={`/${hubPrefix}/${guide.slug}`}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 hover:border-orange-300 text-decoration-none block"
                    >
                      <h3 className="text-sm font-semibold text-slate-900 m-0 line-clamp-2 leading-normal py-0.5">
                        {guide.title}
                      </h3>
                      {guide.excerpt && (
                        <p className="text-xs text-slate-600 mt-1 mb-0 line-clamp-2">{guide.excerpt}</p>
                      )}
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Category FAQs */}
          <section className="mt-8 bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-8 space-y-4">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2 leading-normal py-0.5 m-0">
              <HelpCircle className="w-5 h-5 text-orange-600" />
              Frequently Asked Questions — {catName}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {faqs.map((faq: { question: string; answer: string }, idx: number) => (
                <div key={idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
                  <h3 className="font-bold text-sm text-slate-900 m-0">{faq.question}</h3>
                  <p className="text-slate-600 text-xs leading-relaxed m-0">{faq.answer}</p>
                </div>
              ))}
            </div>
          </section>
        </main>
      </div>
    </>
  );
}
