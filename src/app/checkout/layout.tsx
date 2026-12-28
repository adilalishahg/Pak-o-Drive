import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: { absolute: 'Checkout | PAKODRIVE' },
  robots: { index: false, follow: false, noarchive: true },
};

export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return children;
}
