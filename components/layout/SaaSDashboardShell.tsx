'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';

import DashboardSidebar from '@/components/layout/DashboardSidebar';
import DashboardTopbar from '@/components/layout/DashboardTopbar';

export default function SaaSDashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const standaloneRoutes = new Set(['/branch-setup', '/pos', '/customers', '/suppliers', '/expenses', '/purchases', '/gst-reports']);
  const isStandalonePage = standaloneRoutes.has(pathname);

  if (isStandalonePage) {
    return <div className="min-h-screen bg-[#f4f6fb]">{children}</div>;
  }

  return (
    <div className="min-h-screen bg-[#f4f6fb]">
      <div className="flex">
        <DashboardSidebar collapsed={collapsed} />
        <div className="min-w-0 flex-1">
          <DashboardTopbar onToggleSidebar={() => setCollapsed((prev) => !prev)} />
          <main className={pathname === '/inventory' ? 'p-5 lg:p-6' : 'p-6'}>{children}</main>
        </div>
      </div>
    </div>
  );
}
