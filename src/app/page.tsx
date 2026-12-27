import type { Metadata } from 'next';
import Link from 'next/link';
import { getCachedHomeProducts, getCachedAllCategories } from '../lib/cache';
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
  const [products, categories] = await Promise.all([
    getCachedHomeProducts(),
    getCachedAllCategories(),
  ]);

  return (
    <>
      <h1 className="sr-only">Pakodrive Pakistan – Car, Bike, Mobile Accessories &amp; Everyday Gadgets</h1>
      <HomePageClient
        initialProducts={products}
        initialCategories={categories}
      />
      {/* Keep useful visible SEO copy near the bottom, not between header, ticker and hero. */}
      <section aria-label="About Pakodrive" style={{background:'#fff',padding:'18px 20px',borderTop:'1px solid #e2e8f0'}}>
        <div style={{maxWidth:1200,margin:'0 auto'}}>
          <h2 style={{fontSize:20,lineHeight:1.4,fontWeight:700,margin:'0 0 6px'}}>
            Pakodrive Pakistan – Car, Bike, Mobile Accessories &amp; Everyday Gadgets
          </h2>
          <p style={{fontSize:14,margin:0,color:'#475569'}}>
            Cash on Delivery across Pakistan · <Link href="/car-accessories-rawalpindi-islamabad" style={{fontWeight:600,textDecoration:'underline'}}>Shop car accessories in Rawalpindi &amp; Islamabad</Link>
          </p>
        </div>
      </section>
    </>
  );
}
