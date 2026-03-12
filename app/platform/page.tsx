import Image from 'next/image';
import Link from 'next/link';
import ModuleExplorer from '@/components/platform/ModuleExplorer';
import {
  getStageCount,
  launchPlan,
  platformMetrics,
  platformModules,
  stageOrder,
  targetStores,
} from '@/lib/data/platform-modules';

export default function PlatformPage() {
  const readyCount = getStageCount('Ready');
  const inProgressCount = getStageCount('In Progress');
  const plannedCount = getStageCount('Planned');

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-blue-50/50">
      <div className="mx-auto max-w-7xl space-y-10 px-6 py-10 lg:px-10 lg:py-14">
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/50">
          <div className="grid gap-8 p-8 lg:grid-cols-[1.2fr_1fr] lg:p-10">
            <div className="space-y-6">
              <div className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">
                Platform Command Center
              </div>

              <div className="space-y-3">
                <h1 className="text-3xl font-black tracking-tight text-slate-900 md:text-5xl">INOTECH SmartPOS Web App Blueprint</h1>
                <p className="max-w-2xl text-slate-600">
                  Built from your supplied product strategy: strong SaaS foundation, transaction-safe POS engine, credit accounting strength,
                  and a clear launch path to private pilot.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">Ready</p>
                  <p className="mt-2 text-3xl font-black text-emerald-800">{readyCount}</p>
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-700">In Progress</p>
                  <p className="mt-2 text-3xl font-black text-amber-800">{inProgressCount}</p>
                </div>
                <div className="rounded-2xl border border-slate-300 bg-slate-100 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-700">Planned</p>
                  <p className="mt-2 text-3xl font-black text-slate-800">{plannedCount}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Link
                  href="/product-overview"
                  className="rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  Open Product Overview
                </Link>
                <Link
                  href="/login"
                  className="rounded-full border border-slate-300 px-6 py-3 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700"
                >
                  Open SmartPOS Login
                </Link>
              </div>
            </div>

            <div className="space-y-4">
              <article className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                <Image
                  src="/screens/inotech-executive-dashboard-1.png"
                  alt="Executive dashboard"
                  width={1200}
                  height={760}
                  className="h-full w-full object-cover"
                  priority
                />
              </article>
              <article className="rounded-2xl border border-blue-200 bg-blue-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Launch Signal</p>
                <p className="mt-2 text-sm font-medium text-blue-900">{platformMetrics.launchStatus}</p>
                <p className="mt-1 text-xs text-blue-700">Overall readiness: {platformMetrics.overallReadiness}%</p>
                <p className="text-xs text-blue-700">Security level: {platformMetrics.securityLevel}</p>
              </article>
            </div>
          </div>
        </section>

        <section className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-black text-slate-900">6-Step Pilot Roadmap</h2>
            <ol className="mt-4 space-y-3 text-sm text-slate-700">
              {launchPlan.map((step, index) => (
                <li key={step} className="rounded-xl border border-slate-200 px-4 py-3">
                  {index + 1}. {step}
                </li>
              ))}
            </ol>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-black text-slate-900">Best Fit Stores</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {targetStores.map((store) => (
                <span key={store} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700">
                  {store}
                </span>
              ))}
            </div>

            <div className="mt-6 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-700">Product Position</p>
              <p className="mt-2 text-sm text-indigo-900">Not just billing software. This is a retail operating system with SaaS-grade controls.</p>
            </div>
          </article>
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="text-2xl font-black text-slate-900">Module Explorer</h2>
            <p className="text-slate-600">Browse by readiness stage and open each module for implementation detail.</p>
          </div>
          <ModuleExplorer modules={platformModules} stageOrder={stageOrder} />
        </section>
      </div>
    </main>
  );
}
