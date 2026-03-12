import Image from 'next/image';
import ScreenGallery from '@/components/overview/ScreenGallery';
import {
  coreMvpReady,
  engineModules,
  foundationModules,
  launchRoadmap,
  levelTable,
  nextLayerItems,
  productMeta,
  screenshotCatalog,
  securityChecklist,
  targetSegments,
  uniqueSellingPoints,
} from '@/lib/data/product-overview';

function Stars({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: 5 }).map((_, index) => (
        <span key={index} className={`text-lg ${index < rating ? 'text-amber-500' : 'text-slate-300'}`}>
          ★
        </span>
      ))}
    </div>
  );
}

export default function ProductOverviewPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100">
      <div className="mx-auto max-w-7xl space-y-14 px-6 py-10 lg:px-10 lg:py-14">
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60">
          <div className="grid gap-8 p-8 lg:grid-cols-[1.2fr_1fr] lg:p-10">
            <div className="space-y-6">
              <div className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">
                Product Overview
              </div>
              <div className="space-y-3">
                <h1 className="text-3xl font-black tracking-tight text-slate-900 md:text-4xl">{productMeta.name}</h1>
                <p className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">{productMeta.type}</p>
                <p className="text-lg font-medium text-slate-700">{productMeta.category}</p>
              </div>
              <p className="max-w-2xl text-slate-600">{productMeta.summary}</p>
              <div className="flex flex-wrap gap-3">
                <a
                  href="/login"
                  className="rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  Open SmartPOS
                </a>
                <a
                  href="/platform"
                  className="rounded-full border border-blue-300 bg-blue-50 px-6 py-3 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
                >
                  Open Platform App
                </a>
                <a
                  href="#screens"
                  className="rounded-full border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700"
                >
                  View Screens
                </a>
              </div>
            </div>
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
              <Image
                src="/screens/stitch-inotech-executive-dashboard.png"
                alt="INOTECH executive dashboard"
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 40vw"
              />
            </div>
          </div>
        </section>

        <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {foundationModules.map((module) => (
            <article key={module.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-700">{module.status}</p>
              <h2 className="mt-2 text-lg font-bold text-slate-900">{module.title}</h2>
              <p className="mt-2 text-sm text-slate-600">{module.summary}</p>
              <ul className="mt-4 space-y-1.5 text-sm text-slate-700">
                {module.highlights.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </article>
          ))}
        </section>

        <section className="space-y-5">
          <div>
            <h2 className="text-2xl font-black text-slate-900">POS and Finance Engines</h2>
            <p className="text-slate-600">Core billing, shift, inventory, and credit systems currently powering the retail flow.</p>
          </div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {engineModules.map((module) => (
              <article key={module.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{module.status}</div>
                <h3 className="mt-3 text-lg font-bold text-slate-900">{module.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{module.summary}</p>
                <ul className="mt-4 space-y-1.5 text-sm text-slate-700">
                  {module.highlights.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section className="grid gap-5 lg:grid-cols-2">
          <article className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
            <h3 className="text-lg font-black text-emerald-800">Security and Data Safety</h3>
            <ul className="mt-4 space-y-2 text-sm text-emerald-900">
              {securityChecklist.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </article>
          <article className="rounded-2xl border border-blue-200 bg-blue-50 p-6">
            <h3 className="text-lg font-black text-blue-900">Core MVP Readiness</h3>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {coreMvpReady.map((item) => (
                <div key={item} className="rounded-xl bg-white px-3 py-2 text-sm font-medium text-blue-900 shadow-sm">
                  {item}
                </div>
              ))}
            </div>
          </article>
        </section>

        <section className="grid gap-5 xl:grid-cols-[1.1fr_1fr]">
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-black text-slate-900">Current Product Level</h3>
            <div className="mt-4 space-y-3">
              {levelTable.map((row) => (
                <div key={row.area} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{row.area}</p>
                      <p className="text-sm text-slate-500">{row.note}</p>
                    </div>
                    <Stars rating={row.rating} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-sm font-semibold text-slate-700">Market Launch Readiness: 75% to 80%</p>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-black text-slate-900">Next Strategic Move</h3>
            <ol className="mt-4 space-y-2 text-sm text-slate-700">
              {launchRoadmap.map((step, index) => (
                <li key={step}>
                  {index + 1}. {step}
                </li>
              ))}
            </ol>
            <h4 className="mt-6 text-sm font-black uppercase tracking-[0.16em] text-slate-500">Next Layer Pending</h4>
            <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
              {nextLayerItems.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </article>
        </section>

        <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-1">
            <h3 className="text-lg font-black text-slate-900">Target Segments</h3>
            <div className="mt-4 flex flex-wrap gap-2">
              {targetSegments.map((item) => (
                <span key={item} className="rounded-full bg-slate-100 px-3 py-1.5 text-sm text-slate-700">
                  {item}
                </span>
              ))}
            </div>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:col-span-2 xl:col-span-2">
            <h3 className="text-lg font-black text-slate-900">What Makes INOTECH Different</h3>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {uniqueSellingPoints.map((item) => (
                <div key={item} className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-900">
                  {item}
                </div>
              ))}
            </div>
          </article>
        </section>

        <section id="screens" className="space-y-5">
          <div>
            <h2 className="text-2xl font-black text-slate-900">Design Screen Library</h2>
            <p className="text-slate-600">
              Full screenshot pack from your supplied archive. Use this as a visual map for module implementation.
            </p>
          </div>
          <ScreenGallery items={screenshotCatalog} />
        </section>
      </div>
    </main>
  );
}
