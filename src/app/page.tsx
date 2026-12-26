import type { Metadata } from 'next';
import Link from 'next/link';
import { getCachedHomeProducts, getCachedAllCategories, getCachedSiteSettings } from '../lib/cache';
import { HomePageClient } from '../components/home/HomePageClient';
import {
  DEFAULT_HOME_DESCRIPTION,
  DEFAULT_HOME_TITLE,
  resolveCanonicalBaseUrl,
} from '../lib/seo/config';

export const revalidate = 120;

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = resolveCanonicalBaseUrl();
  return {
    title: {
      absolute: DEFAULT_HOME_TITLE,
    },
    description: DEFAULT_HOME_DESCRIPTION,
    alternates: {
      canonical: siteUrl,
    },
    openGraph: {
      title: DEFAULT_HOME_TITLE,
      description: DEFAULT_HOME_DESCRIPTION,
      url: siteUrl,
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: DEFAULT_HOME_TITLE,
      description: DEFAULT_HOME_DESCRIPTION,
    },
  };
}

export default async function Home() {
  const [products, categories, settings] = await Promise.all([
    getCachedHomeProducts(),
    getCachedAllCategories(),
    getCachedSiteSettings(),
  ]);

  const preloadUrls: string[] = [];

  const getPreloadUrl = (imgUrl: string, width = 384) => {
    if (!imgUrl) return null;
    if (imgUrl.includes('res.cloudinary.com')) {
      const uploadIndex = imgUrl.indexOf('/upload/');
      if (uploadIndex !== -1) {
        const prefix = imgUrl.substring(0, uploadIndex + 8);
        let suffix = imgUrl.substring(uploadIndex + 8);
        suffix = suffix.replace(/^(?:[a-z_]+[,/])*(?:v\d+\/)?/, (match: string) => {
          const versionMatch = match.match(/(v\d+\/)/);
          return versionMatch ? versionMatch[1] : '';
        });
        return `${prefix}f_auto,q_75,w_${width},c_limit/${suffix}`;
      }
    }
    return `/_next/image?url=${encodeURIComponent(imgUrl)}&w=${width}&q=75`;
  };

  const heroBigImg =
    settings?.homepageSections?.heroBig?.imageUrl ||
    'https://images.unsplash.com/photo-1543512214-318c7553f230?auto=format&fit=crop&w=600&q=80';

  if (heroBigImg) {
    const url384 = getPreloadUrl(heroBigImg, 384);
    if (url384) preloadUrls.push(url384);
  }

  return (
    <>
      {preloadUrls.map((url, i) => (
        <link key={i} rel="preload" as="image" href={url} fetchPriority="high" />
      ))}
      <div className="bg-white border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-sm sm:text-base font-extrabold text-slate-900 m-0 leading-normal py-0.5">
            Pakodrive Pakistan — Car, Bike, Mobile Accessories &amp; Everyday Gadgets
          </h1>
          <span className="text-xs text-slate-500">
            Cash on Delivery across Pakistan · <Link href="/car-accessories-rawalpindi-islamabad" className="font-semibold underline">Shop car accessories in Rawalpindi &amp; Islamabad</Link>
          </span>
        </div>
      </div>
      <HomePageClient
        initialProducts={products}
        initialCategories={categories}
      />
    </>
  );
}
