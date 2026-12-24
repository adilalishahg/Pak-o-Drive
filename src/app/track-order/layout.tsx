import type { Metadata } from 'next';
import { resolveCanonicalBaseUrl } from '@/lib/seo/config';

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = resolveCanonicalBaseUrl();
  return {
    title: 'Track Your Order',
    description: 'Track your Pakodrive parcel status using your order ID and phone number.',
    robots: {
      index: false,
      follow: true,
    },
    alternates: {
      canonical: `${siteUrl}/track-order`,
    },
  };
}

export default function TrackOrderLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
