'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BadgeIndianRupee,
  Boxes,
  ClipboardList,
  FileSpreadsheet,
  Grid2x2,
  Home,
  Link2,
  Logs,
  PackageCheck,
  ShieldCheck,
  Settings,
  ShoppingCart,
  Store,
  Users,
} from 'lucide-react';

const navItems = [
  { href: '/app', label: 'Home', Icon: Home },
  { href: '/pos', label: 'POS', Icon: ShoppingCart },
  { href: '/branch-setup', label: 'Branch Setup', Icon: Store },
  { href: '/inventory', label: 'Inventory', Icon: Boxes },
  { href: '/crm', label: 'CRM', Icon: Users },
  { href: '/reports', label: 'Reports', Icon: FileSpreadsheet },
  { href: '/shift-management', label: 'Shift', Icon: BadgeIndianRupee },
  { href: '/credit-settlement', label: 'Credit', Icon: ShieldCheck },
  { href: '/subscription', label: 'Subscription', Icon: Settings },
  { href: '/integrations', label: 'Integrations', Icon: Link2 },
  { href: '/audit-logs', label: 'Audit', Icon: Logs },
] as const;

export default function DashboardChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPOS = pathname === '/pos';
  const isBranchSetup = pathname === '/branch-setup';

  if (isBranchSetup) {
    return (
      <div className="min-h-screen bg-[#f4f6fb]">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-20 max-w-[1450px] items-center justify-between px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
                <Store size={18} />
              </div>
              <p className="text-3xl font-black tracking-tight text-slate-900">
                Retail<span className="text-blue-700">Ops</span>
              </p>
            </div>

            <div className="flex items-center gap-6 text-sm font-semibold">
              <Link href="/app" className="text-slate-500 transition hover:text-blue-700">
                Help Center
              </Link>
              <Link href="/app" className="text-slate-500 transition hover:text-blue-700">
                Exit Setup
              </Link>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                JD
              </div>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-[1450px] px-6 py-6">{children}</div>
      </div>
    );
  }

  if (isPOS) {
    const posRail = [
      { href: '/pos', label: 'POS', Icon: Grid2x2 },
      { href: '/inventory', label: 'Inventory', Icon: ClipboardList },
      { href: '/shift-management', label: 'Shift', Icon: BadgeIndianRupee },
      { href: '/reports', label: 'Reports', Icon: PackageCheck },
      { href: '/app', label: 'Dashboard', Icon: Home },
      { href: '/subscription', label: 'Settings', Icon: Settings },
    ] as const;

    return (
      <div className="min-h-screen bg-[#f3f4f8]">
        <header className="border-b border-slate-200 bg-white px-6 py-3">
          <div className="mx-auto flex max-w-[1600px] items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-200">
                <Store size={16} />
              </div>
              <div>
                <p className="text-3xl font-black tracking-tight text-slate-900">SmartPOS</p>
                <p className="text-xs font-semibold text-blue-700">v2.4</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                Online
              </span>
              <div className="text-right">
                <p className="text-sm font-semibold text-slate-900">Sarah Jenkins</p>
                <p className="text-xs text-slate-500">Cashier #42</p>
              </div>
              <div className="h-9 w-9 rounded-full bg-[linear-gradient(160deg,#ffadad,#ff6392)]" />
            </div>
          </div>
        </header>

        <div className="mx-auto flex max-w-[1600px]">
          <aside className="hidden w-[76px] flex-col items-center gap-4 border-r border-slate-200 bg-white py-5 md:flex">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-sm font-black text-white">P</div>
            <nav className="mt-2 flex flex-1 flex-col gap-2">
              {posRail.map(({ href, label, Icon }) => {
                const isActive = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-label={label}
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl border transition ${
                      isActive
                        ? 'border-blue-600 bg-blue-600 text-white shadow-md shadow-blue-200'
                        : 'border-transparent text-slate-400 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-700'
                    }`}
                  >
                    <Icon size={18} />
                  </Link>
                );
              })}
            </nav>
            <div className="h-5 w-5 rounded-full border border-slate-200 bg-emerald-100" />
          </aside>

          <div className="min-w-0 flex-1 p-4 md:p-6">{children}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6fb]">
      <div className="mx-auto flex min-h-screen max-w-[1440px]">
        <aside className="hidden w-[76px] flex-col items-center gap-6 border-r border-slate-200 bg-white/70 py-6 backdrop-blur md:flex">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-200">
            <span className="text-sm font-black">P</span>
          </div>

          <nav className="flex flex-1 flex-col gap-3">
            {navItems.map(({ href, label, Icon }) => {
              const isActive = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-label={label}
                  className={`group flex h-11 w-11 items-center justify-center rounded-2xl border transition ${
                    isActive
                      ? 'border-blue-600 bg-blue-600 text-white shadow-md shadow-blue-200'
                      : 'border-transparent bg-transparent text-slate-500 hover:border-slate-200 hover:bg-white'
                  }`}
                >
                  <Icon size={18} />
                </Link>
              );
            })}
          </nav>

          <div className="h-3 w-3 rounded-full bg-emerald-400 shadow-[0_0_0_6px_rgba(16,185,129,0.12)]" />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/70 px-6 py-4 backdrop-blur">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-200 md:hidden">
                <span className="text-sm font-black">P</span>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">SmartPOS</p>
                <p className="text-sm font-bold text-slate-900">RetailOps Console</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/app"
                className="hidden rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600 transition hover:border-blue-300 hover:text-blue-700 sm:inline-flex"
              >
                Control Center
              </Link>
              <Link
                href="/login"
                className="hidden rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600 transition hover:border-rose-300 hover:text-rose-700 sm:inline-flex"
              >
                Logout
              </Link>
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">JD</div>
            </div>
          </header>

          <div className="min-w-0 flex-1 px-6 py-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
