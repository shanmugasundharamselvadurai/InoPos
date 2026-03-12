'use client';

import Image from 'next/image';
import { useMemo, useState } from 'react';
import type { ScreenshotItem } from '@/lib/data/product-overview';

type GroupFilter = 'All' | ScreenshotItem['group'];

interface ScreenGalleryProps {
  items: ScreenshotItem[];
}

export default function ScreenGallery({ items }: ScreenGalleryProps) {
  const groups = useMemo(() => ['All', ...Array.from(new Set(items.map((item) => item.group)))] as GroupFilter[], [items]);

  const [activeGroup, setActiveGroup] = useState<GroupFilter>('All');

  const visibleItems = useMemo(
    () => (activeGroup === 'All' ? items : items.filter((item) => item.group === activeGroup)),
    [activeGroup, items]
  );

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap gap-3">
        {groups.map((group) => {
          const isActive = activeGroup === group;
          return (
            <button
              key={group}
              onClick={() => setActiveGroup(group)}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                isActive
                  ? 'border-blue-600 bg-blue-600 text-white shadow-md shadow-blue-200'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              {group}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {visibleItems.map((item) => (
          <article
            key={item.slug}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
          >
            <a href={`/screens/${item.slug}.png`} target="_blank" rel="noreferrer">
              <div className="relative aspect-[16/10] bg-slate-100">
                <Image
                  src={`/screens/${item.slug}.png`}
                  alt={item.title}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
                />
              </div>
            </a>
            <div className="space-y-2 p-4">
              <div className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">{item.group}</div>
              <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
