'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BadgePercent,
  BarChart3,
  Boxes,
  Building2,
  CreditCard,
  FileBadge2,
  Gift,
  LayoutDashboard,
  PackagePlus,
  PlugZap,
  Receipt,
  Settings2,
  ShoppingCart,
  Truck,
  UserCog,
  Users,
} from 'lucide-react';

import { dashboardNav, type NavItem } from '@/lib/data/dashboard-navigation';

const iconMap = {
  LayoutDashboard,
  ShoppingCart,
  Boxes,
  Users,
  Truck,
  PackagePlus,
  Receipt,
  BarChart3,
  FileBadge2,
  Gift,
  BadgePercent,
  PlugZap,
  UserCog,
  Building2,
  CreditCard,
  Settings2,
} as const;

function NavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const pathname = usePathname();
  const Icon = iconMap[item.icon];
  const isActive = pathname === item.href;

  return (
    <Link
      href={item.href}
      className={`group flex h-11 items-center rounded-xl border px-3 transition ${
        isActive
          ? 'border-blue-500/40 bg-[#2341ff] text-white shadow-[0_10px_18px_rgba(35,65,255,0.45)]'
          : 'border-transparent text-blue-100/85 hover:border-white/10 hover:bg-white/5 hover:text-white'
      } ${collapsed ? 'justify-center' : 'gap-3'}`}
      title={item.label}
      aria-label={item.label}
    >
      <Icon size={18} />
      {!collapsed ? <span className="text-sm font-semibold tracking-tight">{item.label}</span> : null}
    </Link>
  );
}

export default function DashboardSidebar({ collapsed }: { collapsed: boolean }) {
  const sections: Array<{ key: NavItem['section']; label: string }> = [
    { key: 'main', label: 'Main Menu' },
    { key: 'management', label: 'Management' },
    { key: 'analytics', label: 'Analytics' },
    { key: 'system', label: 'System' },
  ];

  return (
    <aside
      className={`sticky top-0 h-screen border-r border-[#182149] bg-[linear-gradient(180deg,#0f1b4a_0%,#121c45_100%)] text-white transition-all duration-200 ${
        collapsed ? 'w-[88px]' : 'w-[260px]'
      }`}
    >
      <div className="flex h-[74px] items-center gap-3 border-b border-white/10 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2341ff] text-sm font-black text-white shadow-[0_6px_16px_rgba(35,65,255,0.45)]">
          I
        </div>
        {!collapsed ? (
          <div className="min-w-0">
            <p className="text-[24px] font-black tracking-tight leading-none">INOTECH</p>
            <p className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.12em] text-blue-200/85">Smart POS</p>
          </div>
        ) : null}
      </div>

      <div className="h-[calc(100vh-74px)] overflow-y-auto px-3 pb-3 pt-4">
        {sections.map((section) => {
          const items = dashboardNav.filter((item) => item.section === section.key);
          if (items.length === 0) return null;

          return (
            <div key={section.key} className="mb-4">
              {!collapsed ? (
                <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-200/65">{section.label}</p>
              ) : null}
              <nav className="space-y-1.5">
                {items.map((item) => (
                  <NavLink key={item.href} item={item} collapsed={collapsed} />
                ))}
              </nav>
            </div>
          );
        })}

        <div className={`mt-6 border-t border-white/10 pt-4 ${collapsed ? 'px-0' : 'px-2'}`}>
          <div className={`flex items-center gap-3 ${collapsed ? 'justify-center' : ''}`}>
            <div className="h-9 w-9 rounded-full bg-[linear-gradient(145deg,#ffd1a7,#ff8a68)]" />
            {!collapsed ? (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">Alex Morgan</p>
                <p className="truncate text-xs text-blue-200/80">Store Manager</p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </aside>
  );
}
