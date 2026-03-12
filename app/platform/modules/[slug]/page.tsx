import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getModuleBySlug, platformModules } from '@/lib/data/platform-modules';

function stageBadge(stage: 'Ready' | 'In Progress' | 'Planned') {
  if (stage === 'Ready') return 'border-emerald-300 bg-emerald-50 text-emerald-700';
  if (stage === 'In Progress') return 'border-amber-300 bg-amber-50 text-amber-700';
  return 'border-slate-300 bg-slate-100 text-slate-700';
}

export function generateStaticParams() {
  return platformModules.map((module) => ({ slug: module.slug }));
}

export default async function ModuleDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const selectedModule = getModuleBySlug(slug);

  if (!selectedModule) notFound();

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-blue-50/40">
      <div className="mx-auto max-w-6xl space-y-8 px-6 py-10 lg:px-10 lg:py-14">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <Link href="/platform" className="text-sm font-semibold text-blue-700 hover:text-blue-800">
              ← Back to Platform
            </Link>
            <h1 className="text-3xl font-black tracking-tight text-slate-900">{selectedModule.title}</h1>
          </div>

          <div className="flex items-center gap-2">
            <span className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] ${stageBadge(selectedModule.stage)}`}>
              {selectedModule.stage}
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">
              {selectedModule.track}
            </span>
          </div>
        </div>

        <section className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="relative aspect-[16/10] bg-slate-100">
              <Image
                src={`/screens/${selectedModule.screenshot}.png`}
                alt={selectedModule.title}
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 66vw"
                priority
              />
            </div>
          </article>

          <article className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Module Summary</p>
              <p className="mt-2 text-sm text-slate-700">{selectedModule.summary}</p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Business Value</p>
              <p className="mt-2 text-sm text-slate-700">{selectedModule.businessValue}</p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                <span>Readiness</span>
                <span>{selectedModule.readiness}%</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-slate-200">
                <div className="h-2 rounded-full bg-blue-600" style={{ width: `${selectedModule.readiness}%` }} />
              </div>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Next Action</p>
              <p className="mt-1 text-sm text-blue-900">{selectedModule.nextAction}</p>
            </div>
          </article>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-black text-slate-900">Capabilities</h2>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {selectedModule.capabilities.map((capability) => (
              <li key={capability} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                {capability}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
