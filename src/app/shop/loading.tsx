export default function ShopLoading() {
  return (
    <main aria-busy="true" aria-label="Loading shop products" className="px-3 py-4 max-w-[1440px] mx-auto bg-slate-50">
      <p role="status" className="text-sm text-slate-600 mb-3">Loading products…</p>
      <div aria-hidden="true" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="rounded-xl border border-slate-200 bg-white p-3 animate-pulse">
            <div className="aspect-square rounded-lg bg-slate-100" />
            <div className="h-4 mt-3 rounded bg-slate-100" />
            <div className="h-4 w-2/3 mt-2 rounded bg-slate-100" />
            <div className="h-8 mt-4 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </main>
  );
}
