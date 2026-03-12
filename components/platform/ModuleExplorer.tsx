'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { ModuleStage, PlatformModule } from '@/lib/data/platform-modules';

type StageFilter = 'All' | ModuleStage;

interface ModuleExplorerProps {
  modules: PlatformModule[];
  stageOrder: ModuleStage[];
}

function stageStyle(stage: ModuleStage) {
  if (stage === 'Ready') return 'border-emerald-300 bg-emerald-50 text-emerald-700';
  if (stage === 'In Progress') return 'border-amber-300 bg-amber-50 text-amber-700';
  return 'border-slate-300 bg-slate-100 text-slate-700';
}

export default function ModuleExplorer({ modules, stageOrder }: ModuleExplorerProps) {
  const [query, setQuery] = useState('');
  const [activeStage, setActiveStage] = useState<StageFilter>('All');

  const stageFilters = useMemo(() => ['All', ...stageOrder] as StageFilter[], [stageOrder]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    return modules.filter((item) => {
      const matchStage = activeStage === 'All' || item.stage === activeStage;
      const matchQuery =
        normalized.length === 0 ||
        item.title.toLowerCase().includes(normalized) ||
        item.track.toLowerCase().includes(normalized) ||
        item.summary.toLowerCase().includes(normalized);

      return matchStage && matchQuery;
    });
  }, [activeStage, modules, query]);

  return (
    <section className="space-y-6">
      <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_auto] md:items-center">
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search modules, tracks, capabilities"
          className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none transition focus:border-blue-400"
        />

        <div className="flex flex-wrap gap-2">
          {stageFilters.map((stage) => {
            const isActive = activeStage === stage;
            return (
              <button
                key={stage}
                onClick={() => setActiveStage(stage)}
                className={`rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] transition ${
                  isActive
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-300 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'
                }`}
              >
                {stage}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((module) => (
          <article key={module.slug} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
            <Link href={`/platform/modules/${module.slug}`} className="block">
              <div className="relative aspect-[16/10] bg-slate-100">
                <Image
                  src={`/screens/${module.screenshot}.png`}
                  alt={module.title}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
                />
              </div>
            </Link>

            <div className="space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${stageStyle(module.stage)}`}>{module.stage}</span>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                  {module.track}
                </span>
              </div>

              <h3 className="text-lg font-bold text-slate-900">{module.title}</h3>
              <p className="text-sm text-slate-600">{module.summary}</p>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <span>Readiness</span>
                  <span>{module.readiness}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200">
                  <div className="h-2 rounded-full bg-blue-600" style={{ width: `${module.readiness}%` }} />
                </div>
              </div>

              <Link
                href={`/platform/modules/${module.slug}`}
                className="inline-flex rounded-full border border-blue-300 bg-blue-50 px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700 transition hover:bg-blue-100"
              >
                View Module
              </Link>
            </div>
          </article>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No modules found for this filter. Try a different keyword or stage.
        </div>
      ) : null}
    </section>
  );
}
