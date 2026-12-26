import type { Metadata } from 'next';
import Link from 'next/link';
import { resolveCanonicalBaseUrl } from '@/lib/seo/config';

const path = '/car-accessories-rawalpindi-islamabad';
const title = 'Car Accessories in Rawalpindi & Islamabad';
const description = 'Shop car accessories, LED headlights, car care, perfumes and more with Pakodrive. Online orders and cash on delivery in Rawalpindi and Islamabad.';
export function generateMetadata(): Metadata {
  const canonical = resolveCanonicalBaseUrl() + path;
  return { title, description, alternates: { canonical }, openGraph: {
    title, description, url: canonical, type: 'website', locale: 'en_PK',
  } };
}

const categories = [
  { name: 'Car accessories', href: '/category/car-accessories', info: 'Find practical accessories for your daily vehicle.' },
  { name: 'LED headlights and DRL', href: '/category/car-lights', info: 'Check bulb socket type and fitment before ordering.' },
  { name: 'Car care and detailing', href: '/category/car-care-polish', info: 'Explore cleaning and detailing products for your interior and exterior.' },
  { name: 'Car perfumes', href: '/category/perfumes', info: 'Compare dashboard fragrance and diffuser options.' },
  { name: 'Side mirrors', href: '/category/exterior-mirrors', info: 'Match your vehicle model and mirror side.' },
];

export default function TwinCitiesShopPage() {
  return (
    <article className="max-w-6xl mx-auto px-4 sm:px-6 py-10 text-slate-900">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600 mb-6"><Link href="/">Home</Link> / <span aria-current="page">Rawalpindi &amp; Islamabad</span></nav>
      <header className="rounded-3xl border border-slate-200 bg-slate-50 p-6 sm:p-10">
        <p className="text-sm font-semibold text-slate-600">Pakodrive · Twin Cities</p>
        <h1 className="text-3xl sm:text-5xl font-bold mb-4">Car Accessories in Rawalpindi &amp; Islamabad</h1>
        <p className="text-base sm:text-lg max-w-3xl">Shop online with Pakodrive, based in Rawalpindi. Compare vehicle accessories, LED lighting, car care and fragrances, with cash on delivery available in the twin cities and across Pakistan.</p>
        <Link href="/shop?category=car-accessories" className="btn btn-dark mt-4">Shop car accessories</Link>
      </header>
      <section aria-labelledby="categories" className="mt-10">
        <h2 id="categories" className="text-2xl font-bold mb-5">Shop by category</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map(c => <Link key={c.href} href={c.href} className="block border border-slate-200 rounded-2xl p-5 hover:border-slate-600 no-underline">
            <h3 className="text-lg font-bold text-slate-900">{c.name}</h3><p className="text-slate-700 m-0">{c.info}</p>
          </Link>)}
        </div>
      </section>
      <section aria-labelledby="order" className="mt-10 border-t border-slate-200 pt-8">
        <h2 id="order" className="text-2xl font-bold mb-3">Ordering in the twin cities</h2>
        <ol className="list-decimal pl-6 space-y-2 text-slate-700">
          <li>Choose your product and the correct variant for your vehicle.</li>
          <li>Add it to your cart and enter your Rawalpindi or Islamabad delivery address at checkout.</li>
          <li>Review the current delivery charges, stock and cash-on-delivery terms before placing your order.</li>
        </ol>
        <p>Need help selecting a headlight socket or vehicle accessory? <Link className="underline" href="/contact">Contact Pakodrive</Link> with your vehicle model, year and the product you are considering.</p>
        <div className="flex flex-wrap gap-3 mt-4"><Link href="/shipping-policy" className="btn btn-outline-dark">Delivery information</Link><Link href="/return-policy" className="btn btn-outline-dark">Returns policy</Link></div>
      </section>
    </article>
  );
}
