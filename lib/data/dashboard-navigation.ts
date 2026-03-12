export type NavItem = {
  href: string;
  label: string;
  section: 'main' | 'management' | 'analytics' | 'system';
  icon:
    | 'LayoutDashboard'
    | 'ShoppingCart'
    | 'Boxes'
    | 'Users'
    | 'Truck'
    | 'PackagePlus'
    | 'Receipt'
    | 'BarChart3'
    | 'FileBadge2'
    | 'Gift'
    | 'BadgePercent'
    | 'PlugZap'
    | 'UserCog'
    | 'Building2'
    | 'CreditCard'
    | 'Settings2';
};

export const dashboardNav: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', section: 'main', icon: 'LayoutDashboard' },
  { href: '/pos', label: 'Sales & POS', section: 'main', icon: 'ShoppingCart' },
  { href: '/inventory', label: 'Inventory', section: 'management', icon: 'Boxes' },
  { href: '/customers', label: 'Customers', section: 'management', icon: 'Users' },
  { href: '/suppliers', label: 'Suppliers', section: 'management', icon: 'Truck' },
  { href: '/purchases', label: 'Purchases', section: 'management', icon: 'PackagePlus' },
  { href: '/expenses', label: 'Expenses', section: 'management', icon: 'Receipt' },
  { href: '/reports', label: 'Reports', section: 'analytics', icon: 'BarChart3' },
  { href: '/gst-reports', label: 'GST Reports', section: 'analytics', icon: 'FileBadge2' },
  { href: '/referrals', label: 'Referrals', section: 'analytics', icon: 'Gift' },
  { href: '/loyalty', label: 'Loyalty', section: 'analytics', icon: 'BadgePercent' },
  { href: '/integrations', label: 'Integrations', section: 'system', icon: 'PlugZap' },
  { href: '/staff', label: 'Staff', section: 'system', icon: 'UserCog' },
  { href: '/branches', label: 'Branches', section: 'system', icon: 'Building2' },
  { href: '/subscription', label: 'Subscription', section: 'system', icon: 'CreditCard' },
  { href: '/settings', label: 'Settings', section: 'system', icon: 'Settings2' },
];
