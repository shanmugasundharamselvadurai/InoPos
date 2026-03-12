export interface CapabilityCard {
  title: string;
  status: string;
  summary: string;
  highlights: string[];
}

export interface LevelRow {
  area: string;
  rating: 1 | 2 | 3 | 4 | 5;
  note: string;
}

export interface ScreenshotItem {
  slug: string;
  title: string;
  group: 'Core Operations' | 'SaaS and Admin' | 'Finance and Reports' | 'Growth and CX' | 'Executive Views';
}

export const productMeta = {
  name: 'INOTECH SmartPOS',
  type: 'Multi-tenant Cloud SaaS',
  category: 'Retail Operating System (POS + Inventory + CRM + Credit)',
  summary:
    'A full retail operating platform designed for billing, inventory, customer relationships, credit workflows, and multi-branch operations.',
};

export const foundationModules: CapabilityCard[] = [
  {
    title: 'SaaS Multi-Tenant Engine',
    status: 'Production-grade',
    summary: 'Each business is isolated as its own tenant with strict data boundaries.',
    highlights: ['Tenant-based architecture', 'RLS isolation', 'JWT access enforcement', 'Server-side Supabase controls'],
  },
  {
    title: 'Authentication System',
    status: 'Complete',
    summary: 'Signup and session management pipeline is ready for role-based access.',
    highlights: ['Tenant auto-creation on signup', 'Owner role auto assignment', 'Session handling', 'Role checks ready'],
  },
  {
    title: 'Branch Management',
    status: 'Enterprise-ready',
    summary: 'Supports multi-branch operations with plan-aware controls.',
    highlights: ['Multi-branch structure', 'Plan limit enforcement', 'Branch isolation'],
  },
  {
    title: 'Product and Inventory Core',
    status: 'Retail-ready',
    summary: 'Covers product lifecycle and stock behavior with branch-aware filtering.',
    highlights: ['Product CRUD', 'Branch filtering', 'Stock tracking', 'Negative stock prevention'],
  },
];

export const engineModules: CapabilityCard[] = [
  {
    title: 'Atomic POS Billing Engine (RPC)',
    status: 'Professional grade',
    summary: 'Sale lifecycle executes in a single transaction and rolls back on failure.',
    highlights: ['Sale create', 'Items insert', 'Stock deduction', 'Loyalty update', 'Shift link', 'Payment insert'],
  },
  {
    title: 'Split Payment Support',
    status: 'Advanced POS level',
    summary: 'Supports mixed payment combinations in one invoice.',
    highlights: ['Cash', 'UPI', 'Card', 'Credit', 'Any valid combination'],
  },
  {
    title: 'Shift Management',
    status: 'Retail counter ready',
    summary: 'Shift controls are designed for practical cashier operations.',
    highlights: ['Single active shift per cashier', 'Open/close validation', 'Auto reconciliation', 'Expected vs actual cash'],
  },
  {
    title: 'Credit Accounting Engine',
    status: 'Differentiator',
    summary: 'Credit accumulation and settlement are integrated safely with transactional rules.',
    highlights: [
      'Credit accumulation in sale transaction',
      'Dedicated settlement RPC',
      'Over-settlement protection',
      'Settlement history trail',
    ],
  },
  {
    title: 'Inventory Movement Tracking',
    status: 'Enterprise foundation',
    summary: 'Inventory logs are positioned to support audit and predictive intelligence.',
    highlights: ['SALE log', 'PURCHASE log', 'ADJUSTMENT log', 'DAMAGE log', 'TRANSFER log'],
  },
];

export const securityChecklist = [
  'RLS enforced across tenant-scoped tables',
  'Tenant isolation validated with Supabase policies',
  'Atomic transaction path for critical billing flow',
  'Server-side action pattern for sensitive operations',
  'Over-settlement protection in credit settlement flow',
  'Stock validation in transactional sale flow',
];

export const coreMvpReady = [
  'Billing',
  'Split payments',
  'Credit sales',
  'Credit settlement',
  'Inventory deduction',
  'Multi-branch operation',
  'Shift control',
  'Loyalty points',
  'Tenant isolation',
];

export const nextLayerItems = [
  'Dashboard live metrics wiring',
  'Customer ledger UI',
  'Inventory ledger UI',
  'GST summary reports',
  'Staff performance reports',
  'Subscription enforcement UI',
  'SaaS admin panel',
  'Offline sync strategy',
];

export const levelTable: LevelRow[] = [
  { area: 'Architecture', rating: 5, note: 'Strong' },
  { area: 'POS Engine', rating: 5, note: 'Strong' },
  { area: 'Credit System', rating: 5, note: 'Rare strength' },
  { area: 'Inventory Core', rating: 4, note: 'Strong baseline' },
  { area: 'SaaS Readiness', rating: 4, note: 'Pilot-capable' },
  { area: 'UI Polish', rating: 4, note: 'Near launch quality' },
];

export const targetSegments = ['Tea shops', 'Bakeries', 'Mini supermarkets', 'Medical shops', 'Small retail chains', 'Mobile stores'];

export const uniqueSellingPoints = [
  'Split payment engine',
  'Strong credit accounting flow',
  'Multi-tenant SaaS from day one',
  'Atomic transaction safety',
  'Inventory audit trail',
  'Modern SaaS UI language',
];

export const launchRoadmap = [
  'Finish dashboard live data wiring',
  'Finish customer ledger UI',
  'Complete subscription enforcement layer',
  'Deploy staging environment',
  'Run private pilot with one real shop',
  'Observe usage and iterate',
];

export const screenshotCatalog: ScreenshotItem[] = [
  { slug: 'api-webhook-documentation', title: 'API and Webhook Documentation', group: 'SaaS and Admin' },
  { slug: 'branch-onboarding-wizard', title: 'Branch Onboarding Wizard', group: 'SaaS and Admin' },
  { slug: 'business-setup-wizard-step-1', title: 'Business Setup Wizard Step 1', group: 'SaaS and Admin' },
  { slug: 'credit-settlement-refunds', title: 'Credit Settlement and Refunds', group: 'Finance and Reports' },
  { slug: 'crm-loyalty-engine-management', title: 'CRM and Loyalty Engine Management', group: 'Growth and CX' },
  { slug: 'customer-self-checkout-kiosk', title: 'Customer Self Checkout Kiosk', group: 'Growth and CX' },
  { slug: 'daily-sales-summary-email-template', title: 'Daily Sales Summary Email Template', group: 'Finance and Reports' },
  { slug: 'data-protection-security-overview', title: 'Data Protection and Security Overview', group: 'SaaS and Admin' },
  { slug: 'day-zero-dashboard-empty-state', title: 'Day Zero Dashboard Empty State', group: 'Executive Views' },
  { slug: 'expense-vendor-management', title: 'Expense and Vendor Management', group: 'Finance and Reports' },
  { slug: 'gst-summary-gstr-1-export', title: 'GST Summary and GSTR 1 Export', group: 'Finance and Reports' },
  { slug: 'hardware-health-peripheral-status', title: 'Hardware Health and Peripheral Status', group: 'SaaS and Admin' },
  { slug: 'inotech-executive-dashboard-1', title: 'Inotech Executive Dashboard 1', group: 'Executive Views' },
  { slug: 'inotech-executive-dashboard-2', title: 'Inotech Executive Dashboard 2', group: 'Executive Views' },
  { slug: 'inotech-public-landing-page', title: 'Inotech Public Landing Page', group: 'Executive Views' },
  { slug: 'inter-branch-stock-transfer', title: 'Inter Branch Stock Transfer', group: 'Core Operations' },
  { slug: 'inventory-stock-control-dashboard', title: 'Inventory and Stock Control Dashboard', group: 'Core Operations' },
  { slug: 'legacy-data-migration-tool', title: 'Legacy Data Migration Tool', group: 'SaaS and Admin' },
  { slug: 'legal-trust-center', title: 'Legal and Trust Center', group: 'SaaS and Admin' },
  { slug: 'mobile-stock-take-audit-tool', title: 'Mobile Stock Take and Audit Tool', group: 'Core Operations' },
  { slug: 'multi-branch-performance-report-copy', title: 'Multi Branch Performance Report Variant', group: 'Finance and Reports' },
  { slug: 'multi-branch-performance-report', title: 'Multi Branch Performance Report', group: 'Finance and Reports' },
  { slug: 'multi-branch-staff-rbac-settings', title: 'Multi Branch and Staff RBAC Settings', group: 'SaaS and Admin' },
  { slug: 'multi-tenant-signup-flow', title: 'Multi Tenant Signup Flow', group: 'SaaS and Admin' },
  { slug: 'purchase-entry-stock-inward', title: 'Purchase Entry and Stock Inward', group: 'Core Operations' },
  { slug: 'receipt-invoice-customizer', title: 'Receipt and Invoice Customizer', group: 'Finance and Reports' },
  { slug: 'refer-earn-dashboard', title: 'Refer and Earn Dashboard', group: 'Growth and CX' },
  { slug: 'reports-gst-analytics-dashboard', title: 'Reports and GST Analytics Dashboard', group: 'Finance and Reports' },
  { slug: 'saas-integration-marketplace', title: 'SaaS Integration Marketplace', group: 'SaaS and Admin' },
  { slug: 'shift-management-cash-tracking', title: 'Shift Management and Cash Tracking', group: 'Core Operations' },
  { slug: 'shopify-e-commerce-sync-settings', title: 'Shopify and E Commerce Sync Settings', group: 'Growth and CX' },
  { slug: 'smart-pos-billing-engine', title: 'Smart POS Billing Engine', group: 'Core Operations' },
  { slug: 'stitch-inotech-executive-dashboard', title: 'Stitch Inotech Executive Dashboard', group: 'Executive Views' },
  { slug: 'subscription-billing-history', title: 'Subscription and Billing History', group: 'SaaS and Admin' },
  { slug: 'system-audit-activity-logs', title: 'System Audit and Activity Logs', group: 'SaaS and Admin' },
  { slug: 'system-design-style-guide', title: 'System Design and Style Guide', group: 'SaaS and Admin' },
  { slug: 'tablet-optimized-mobile-pos', title: 'Tablet Optimized Mobile POS', group: 'Core Operations' },
  { slug: 'wastage-damage-entry', title: 'Wastage and Damage Entry', group: 'Core Operations' },
  { slug: 'whatsapp-sms-campaign-manager', title: 'WhatsApp and SMS Campaign Manager', group: 'Growth and CX' },
];
