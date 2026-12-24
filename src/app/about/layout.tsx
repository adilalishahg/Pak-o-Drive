import type { Metadata } from 'next';
import { resolveCanonicalBaseUrl } from '@/lib/seo/config';

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = resolveCanonicalBaseUrl();
  const title = 'About Pakodrive Pakistan';
  const description =
    'Learn about Pakodrive — an online store in Pakistan offering car accessories, bike accessories, mobile accessories, electronics and everyday gadgets with Cash on Delivery.';

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `${siteUrl}/about`,
      type: 'website',
    },
    alternates: {
      canonical: `${siteUrl}/about`,
    },
  };
}

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
