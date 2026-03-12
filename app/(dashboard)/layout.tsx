import SaaSDashboardShell from '@/components/layout/SaaSDashboardShell';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <SaaSDashboardShell>{children}</SaaSDashboardShell>;
}
