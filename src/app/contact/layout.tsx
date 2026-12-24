import type { Metadata } from 'next';
import { resolveCanonicalBaseUrl } from '@/lib/seo/config';

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = resolveCanonicalBaseUrl();
  const title = 'Contact Customer Support';
  const description =
    'Need help with an order? Contact Pakodrive customer support via WhatsApp, phone, or email.';

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `${siteUrl}/contact`,
      type: 'website',
    },
    alternates: {
      canonical: `${siteUrl}/contact`,
    },
  };
}

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
