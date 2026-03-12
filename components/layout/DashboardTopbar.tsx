'use client';

import { Bell, ChevronDown, Menu, Search } from 'lucide-react';
import { usePathname } from 'next/navigation';

function DashboardModeTopbar({ onToggleSidebar }: { onToggleSidebar: () => void }) {
  return (
    <header className="border-b border-slate-200 bg-[#f6f7fb]">
      <div className="flex min-h-[86px] items-center justify-between gap-4 px-5 py-4 lg:px-6">
        <div className="flex min-w-0 items-start gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="mt-0.5 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
            aria-label="Toggle sidebar"
          >
            <Menu size={18} />
          </button>
          <div>
            <h1 className="text-[42px] leading-none font-black tracking-tight text-slate-900">Dashboard Overview</h1>
            <p className="mt-1 text-sm text-slate-500">Welcome back, here&apos;s what&apos;s happening today.</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white p-1">
            <button type="button" className="rounded-lg bg-[#2341ff] px-4 py-1.5 text-xs font-semibold text-white">
              Today
            </button>
            <button type="button" className="rounded-lg px-4 py-1.5 text-xs font-semibold text-slate-500">
              Week
            </button>
            <button type="button" className="rounded-lg px-4 py-1.5 text-xs font-semibold text-slate-500">
              Month
            </button>
          </div>

          <button
            type="button"
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600"
            aria-label="Notifications"
          >
            <Bell size={17} />
            <span className="absolute right-3 top-3 h-2 w-2 rounded-full bg-rose-500" />
          </button>
        </div>
      </div>
    </header>
  );
}

function InventoryModeTopbar({ onToggleSidebar }: { onToggleSidebar: () => void }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="flex h-[74px] items-center justify-between gap-4 px-5 lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
            aria-label="Toggle sidebar"
          >
            <Menu size={18} />
          </button>
          <h1 className="text-4xl font-black tracking-tight text-[#233274]">Stock Control</h1>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-[#f4f6fb] px-4 md:flex md:w-[320px]">
            <Search size={16} className="text-slate-400" />
            <input
              className="h-10 w-full bg-transparent text-sm font-medium text-slate-700 outline-none placeholder:text-slate-400"
              placeholder="Global search..."
            />
          </div>

          <button
            type="button"
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600"
            aria-label="Notifications"
          >
            <Bell size={17} />
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500" />
          </button>

          <button
            type="button"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-[#f4f6fb] px-4 text-sm font-semibold text-slate-700"
          >
            Main Branch
            <ChevronDown size={14} />
          </button>
        </div>
      </div>
    </header>
  );
}

function GenericTopbar({ onToggleSidebar }: { onToggleSidebar: () => void }) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex h-[72px] items-center justify-between gap-4 px-5 lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-700"
            aria-label="Toggle sidebar"
          >
            <Menu size={18} />
          </button>
          <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 md:flex md:w-[340px]">
            <Search size={16} className="text-slate-400" />
            <input
              className="h-10 w-full bg-transparent text-sm font-medium text-slate-700 outline-none placeholder:text-slate-400"
              placeholder="Search products, customers, branches"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-700"
            aria-label="Notifications"
          >
            <Bell size={17} />
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-blue-600" />
          </button>

          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-2.5 py-1.5 hover:border-blue-300"
            aria-label="Profile menu"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">JD</div>
            <div className="hidden text-left sm:block">
              <p className="text-xs font-semibold text-slate-900">John Doe</p>
              <p className="text-[11px] text-slate-500">Owner</p>
            </div>
            <ChevronDown size={14} className="text-slate-500" />
          </button>
        </div>
      </div>
    </header>
  );
}

export default function DashboardTopbar({
  onToggleSidebar,
}: {
  onToggleSidebar: () => void;
}) {
  const pathname = usePathname();

  if (pathname === '/dashboard') return <DashboardModeTopbar onToggleSidebar={onToggleSidebar} />;
  if (pathname === '/inventory') return <InventoryModeTopbar onToggleSidebar={onToggleSidebar} />;
  return <GenericTopbar onToggleSidebar={onToggleSidebar} />;
}
