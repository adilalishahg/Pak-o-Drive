import type { Metadata } from 'next';
import Link from 'next/link';
import { resolveCanonicalBaseUrl } from '@/lib/seo/config';
import { TWIN_CITIES_PRODUCT_SHORTCUTS } from '@/lib/seo/guideShopping';
import { getCuratedProducts } from '@/lib/seo/curatedProducts';

export const revalidate = 300;

const path = '/car-accessories-rawalpindi-islamabad';
const title = 'Car Accessories in Rawalpindi & Islamabad';
const description = 'Buy car accessories in Rawalpindi & Islamabad: solar car perfumes, LED lights, mounting tape and car care. Compare prices and check local delivery and COD.';
export function generateMetadata(): Metadata {
  const canonical = resolveCanonicalBaseUrl() + path;
  return { title, description, alternates: { canonical }, openGraph: {
    title, description, url: canonical, type: 'website', locale: 'en_PK',
  } };
}

const categories = [
  { name: 'Car accessories', href: '/category/car-accessories', info: 'Find practical accessories for your daily vehicle.' },
  { name: 'LED headlights and DRL', href: '/category/car-lights', info: 'Compare H4, H7, H11 and 9005 headlights, DRL and parking lights; verify the original socket before ordering.' },
  { name: 'Car care and detailing', href: '/category/car-care-polish', info: 'Compare car wax, dashboard polish, foam cleaner, tyre care and microfiber towels by pack and surface.' },
  { name: 'Car perfumes', href: '/category/perfumes', info: 'Compare dashboard fragrance, solar-powered diffuser and room spray options.' },
  { name: 'Side mirrors', href: '/category/exterior-mirrors', info: 'Compare Suzuki Mehran single and pair mirror options and match your vehicle model and mirror side.' },
];

export default async function TwinCitiesShopPage() {
  const products = await getCuratedProducts(TWIN_CITIES_PRODUCT_SHORTCUTS);
  return (
    <article className="max-w-6xl mx-auto px-4 sm:px-6 py-10 text-slate-900">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600 mb-6"><Link href="/">Home</Link> / <span aria-current="page">Rawalpindi &amp; Islamabad</span></nav>
      <header className="rounded-3xl border border-slate-200 bg-slate-50 p-6 sm:p-10">
        <p className="text-sm font-semibold text-slate-600">Pakodrive · Twin Cities</p>
        <h1 className="text-3xl sm:text-5xl font-bold mb-4">Car Accessories in Rawalpindi &amp; Islamabad</h1>
        <p className="text-base sm:text-lg max-w-3xl">Shop online with Pakodrive, based in Rawalpindi. Compare vehicle accessories, LED lighting, car care and fragrances, with cash on delivery available in the twin cities and across Pakistan. Free local delivery for eligible Rawalpindi and Islamabad addresses is calculated at checkout.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/category/car-accessories" className="btn btn-dark">Shop car accessories</Link>
          <Link href="/shipping-policy" className="btn btn-outline-dark">Check delivery terms</Link>
        </div>
      </header>
      <section aria-labelledby="categories" className="mt-10">
        <h2 id="categories" className="text-2xl font-bold mb-5">Shop by category</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map(c => <Link key={c.href} href={c.href} className="block border border-slate-200 rounded-2xl p-5 hover:border-slate-600 no-underline">
            <h3 className="text-lg font-bold text-slate-900">{c.name}</h3><p className="text-slate-700 m-0">{c.info}</p>
          </Link>)}
        </div>
      </section>
      {products.length > 0 && (
        <section aria-labelledby="product-shortcuts" className="mt-10">
          <h2 id="product-shortcuts" className="text-2xl font-bold mb-2">Compare car accessories before you order</h2>
          <p className="text-sm text-slate-600 mb-4">View current photos, prices and availability. Confirm product sizing and delivery charges on the listing or at checkout.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {products.map(product => (
              <Link key={product._id} href={`/product/${product.slug}`} prefetch={false} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-4 hover:border-orange-600 no-underline">
                <span className="font-semibold text-slate-900">{product.name}</span>
                <span aria-hidden="true" className="text-orange-700 shrink-0">→</span>
              </Link>
            ))}
          </div>
        </section>
      )}
      <section aria-labelledby="buying-tips" className="mt-10">
        <h2 id="buying-tips" className="text-2xl font-bold mb-4">What to check before buying</h2>
        <ul className="grid gap-3 sm:grid-cols-2 list-none p-0">
          <li className="border border-slate-200 rounded-xl p-4"><Link href="/category/perfumes" className="font-semibold underline">Solar dashboard car perfumes and air fresheners</Link><p className="text-sm text-slate-700 mt-2 m-0">Compare the design, scent and refill description. Choose a secure position away from airbags and the driver’s view.</p></li>
          <li className="border border-slate-200 rounded-xl p-4"><Link href="/category/car-lights" className="font-semibold underline">LED headlights, daytime running lights and parking bulbs</Link><p className="text-sm text-slate-700 mt-2 m-0">Confirm the vehicle’s original socket and installation requirements. Use road-appropriate lighting.</p></li>
          <li className="border border-slate-200 rounded-xl p-4"><Link href="/category/car-care-polish" className="font-semibold underline">Car cleaning and detailing supplies</Link><p className="text-sm text-slate-700 mt-2 m-0">Check which surfaces a cleaner, wax or polish is suitable for. Follow the label and test an inconspicuous spot first.</p></li>
          <li className="border border-slate-200 rounded-xl p-4"><Link href="/category/car-accessories" className="font-semibold underline">Double-sided mounting tape and practical accessories</Link><p className="text-sm text-slate-700 mt-2 m-0">Review the tape size, supported surfaces and preparation instructions before mounting a non-safety-critical accessory.</p></li>
        </ul>
      </section>
      <section aria-labelledby="local-faq" className="mt-10 grid gap-4 sm:grid-cols-2">
        <h2 id="local-faq" className="text-2xl font-bold sm:col-span-2">Buying car accessories locally</h2>
        <div className="border border-slate-200 rounded-2xl p-5"><h3 className="font-bold">Is delivery free in Rawalpindi and Islamabad?</h3><p className="text-slate-700 m-0">Eligible addresses in these cities currently qualify for free delivery. Enter your city at checkout to confirm the current rate before ordering.</p></div>
        <div className="border border-slate-200 rounded-2xl p-5"><h3 className="font-bold">How can I choose the right part?</h3><p className="text-slate-700 m-0">Check fitment, vehicle year, socket or side, as appropriate. Ask our team if your existing part differs from the listing photo.</p></div>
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
