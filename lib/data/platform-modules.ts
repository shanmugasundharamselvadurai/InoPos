export type ModuleStage = 'Ready' | 'In Progress' | 'Planned';

export type ModuleTrack =
  | 'Core Engine'
  | 'SaaS Foundation'
  | 'Finance and Credit'
  | 'Inventory and Ops'
  | 'Analytics and Reports'
  | 'Growth and Integrations';

export interface PlatformModule {
  slug: string;
  title: string;
  stage: ModuleStage;
  track: ModuleTrack;
  readiness: number;
  summary: string;
  businessValue: string;
  capabilities: string[];
  screenshot: string;
  nextAction: string;
}

export const platformModules: PlatformModule[] = [
  {
    slug: 'saas-multi-tenant-engine',
    title: 'SaaS Multi-Tenant Engine',
    stage: 'Ready',
    track: 'SaaS Foundation',
    readiness: 95,
    summary: 'Every business is isolated as a tenant with strict policy boundaries.',
    businessValue: 'Lets one platform securely power many stores and brands.',
    capabilities: ['Tenant isolation (RLS)', 'JWT access controls', 'Server-side Supabase enforcement'],
    screenshot: 'multi-tenant-signup-flow',
    nextAction: 'Harden policy tests with automated tenant breach checks.',
  },
  {
    slug: 'authentication-and-session',
    title: 'Authentication and Session Core',
    stage: 'Ready',
    track: 'SaaS Foundation',
    readiness: 90,
    summary: 'Signup creates tenant context and assigns owner access automatically.',
    businessValue: 'Reduces onboarding friction and keeps account ownership clean.',
    capabilities: ['Owner auto assignment', 'Session persistence', 'Role-aware entry flow'],
    screenshot: 'business-setup-wizard-step-1',
    nextAction: 'Add enterprise SSO and MFA policy toggles.',
  },
  {
    slug: 'branch-management',
    title: 'Branch Management and RBAC',
    stage: 'Ready',
    track: 'SaaS Foundation',
    readiness: 92,
    summary: 'Multi-branch operation with branch-level isolation and staff role controls.',
    businessValue: 'Supports growth from single outlet to chain operations.',
    capabilities: ['Branch onboarding flow', 'Plan limit enforcement', 'Staff RBAC settings'],
    screenshot: 'multi-branch-staff-rbac-settings',
    nextAction: 'Add branch-level approval workflow for sensitive actions.',
  },
  {
    slug: 'product-and-inventory-core',
    title: 'Product and Inventory Core',
    stage: 'Ready',
    track: 'Inventory and Ops',
    readiness: 90,
    summary: 'Branch-filtered catalog with stock safeguards and operational controls.',
    businessValue: 'Keeps shelf data accurate and prevents stock-loss mistakes.',
    capabilities: ['Product CRUD', 'Branch filters', 'Stock tracking', 'Negative stock prevention'],
    screenshot: 'inventory-stock-control-dashboard',
    nextAction: 'Add supplier-linked cost history per SKU.',
  },
  {
    slug: 'atomic-pos-billing-engine',
    title: 'Atomic POS Billing Engine',
    stage: 'Ready',
    track: 'Core Engine',
    readiness: 96,
    summary: 'Sale, line items, stock, loyalty, shift and payment all execute in one transaction.',
    businessValue: 'Prevents partial sales and protects billing consistency under load.',
    capabilities: ['Single RPC sale transaction', 'Rollback on failure', 'Counter-ready billing UX'],
    screenshot: 'smart-pos-billing-engine',
    nextAction: 'Add chaos testing for transaction reliability under peak traffic.',
  },
  {
    slug: 'split-payment-engine',
    title: 'Split Payment Engine',
    stage: 'Ready',
    track: 'Finance and Credit',
    readiness: 94,
    summary: 'Combines cash, UPI, card and credit in a single invoice session.',
    businessValue: 'Improves conversion by supporting real-world checkout patterns.',
    capabilities: ['Multi-tender support', 'Exact settlement validation', 'Payment mix flexibility'],
    screenshot: 'tablet-optimized-mobile-pos',
    nextAction: 'Add payment mode analytics by branch and cashier.',
  },
  {
    slug: 'shift-cash-control',
    title: 'Shift Management and Cash Tracking',
    stage: 'Ready',
    track: 'Core Engine',
    readiness: 88,
    summary: 'Open/close shift rules with expected versus actual cash comparison.',
    businessValue: 'Strengthens cashier accountability and daily reconciliation.',
    capabilities: ['Single active shift per cashier', 'Open-close validations', 'Cash reconciliation'],
    screenshot: 'shift-management-cash-tracking',
    nextAction: 'Add variance reason capture and manager sign-off.',
  },
  {
    slug: 'credit-accounting-engine',
    title: 'Credit Accounting Engine',
    stage: 'Ready',
    track: 'Finance and Credit',
    readiness: 95,
    summary: 'Credit sales and settlements are transaction-safe with over-settlement protection.',
    businessValue: 'Enables trusted ledger sales for local retail relationships.',
    capabilities: ['Credit accumulation', 'Settlement RPC', 'Over-settlement guardrails', 'Settlement history'],
    screenshot: 'credit-settlement-refunds',
    nextAction: 'Expose customer-level aging buckets in UI.',
  },
  {
    slug: 'inventory-movement-tracking',
    title: 'Inventory Movement Tracking',
    stage: 'Ready',
    track: 'Inventory and Ops',
    readiness: 85,
    summary: 'Movement logs cover sale, inward, adjustments, wastage and transfers.',
    businessValue: 'Creates an auditable stock ledger for shrinkage and compliance.',
    capabilities: ['SALE logs', 'PURCHASE logs', 'ADJUSTMENT logs', 'DAMAGE logs', 'TRANSFER logs'],
    screenshot: 'wastage-damage-entry',
    nextAction: 'Add anomaly flags for high-risk stock movements.',
  },
  {
    slug: 'live-dashboard-metrics',
    title: 'Live Dashboard Metrics Wiring',
    stage: 'In Progress',
    track: 'Analytics and Reports',
    readiness: 65,
    summary: 'Executive dashboard surfaces exist and are ready for live backend metrics.',
    businessValue: 'Gives owners real-time visibility into sales and branch performance.',
    capabilities: ['Executive dashboards', 'Day-zero empty states', 'KPI tile structures'],
    screenshot: 'inotech-executive-dashboard-2',
    nextAction: 'Connect KPI cards to live aggregated RPC views.',
  },
  {
    slug: 'customer-ledger-ui',
    title: 'Customer Ledger UI',
    stage: 'In Progress',
    track: 'Finance and Credit',
    readiness: 58,
    summary: 'CRM and credit modules are present but ledger drill-down needs completion.',
    businessValue: 'Improves follow-up speed for receivables collection.',
    capabilities: ['Customer profile base', 'Credit balance base', 'Campaign context integration'],
    screenshot: 'crm-loyalty-engine-management',
    nextAction: 'Implement statement timeline, dues filters, and receipt linking.',
  },
  {
    slug: 'inventory-ledger-ui',
    title: 'Inventory Ledger UI',
    stage: 'In Progress',
    track: 'Inventory and Ops',
    readiness: 60,
    summary: 'Audit visuals exist, but movement-to-stock ledger reconciliation needs full UX.',
    businessValue: 'Helps detect leakages and operational drift faster.',
    capabilities: ['Stock-take screens', 'Transfer and inward screens', 'Damage entry structures'],
    screenshot: 'mobile-stock-take-audit-tool',
    nextAction: 'Add per-SKU movement timeline with opening and closing balance.',
  },
  {
    slug: 'gst-report-suite',
    title: 'GST Summary and Reports',
    stage: 'In Progress',
    track: 'Analytics and Reports',
    readiness: 62,
    summary: 'Reporting dashboards and export views are designed and ready for data wiring.',
    businessValue: 'Reduces monthly compliance effort for store owners.',
    capabilities: ['GST analytics dashboard', 'GSTR-1 export screen', 'Report module layouts'],
    screenshot: 'gst-summary-gstr-1-export',
    nextAction: 'Wire tax aggregates and export file generation pipeline.',
  },
  {
    slug: 'subscription-enforcement',
    title: 'Subscription Enforcement UI',
    stage: 'In Progress',
    track: 'SaaS Foundation',
    readiness: 55,
    summary: 'Billing history views are available but runtime plan enforcement UI is incomplete.',
    businessValue: 'Protects SaaS monetization and upgrade conversion.',
    capabilities: ['Plan history screens', 'Subscription modules', 'Upgrade entry points'],
    screenshot: 'subscription-billing-history',
    nextAction: 'Add hard feature gates and upgrade nudges by module.',
  },
  {
    slug: 'saas-admin-panel',
    title: 'SaaS Admin Panel',
    stage: 'Planned',
    track: 'SaaS Foundation',
    readiness: 35,
    summary: 'Admin oversight console is scoped for tenant governance and support tooling.',
    businessValue: 'Speeds support resolution and platform governance.',
    capabilities: ['Tenant lifecycle controls', 'Audit and activity surfaces', 'Security and trust center'],
    screenshot: 'system-audit-activity-logs',
    nextAction: 'Define admin roles, audit policy, and incident response workflows.',
  },
  {
    slug: 'offline-sync-strategy',
    title: 'Offline Sync Strategy',
    stage: 'Planned',
    track: 'Core Engine',
    readiness: 25,
    summary: 'Offline-first checkout model is a future layer for unstable network environments.',
    businessValue: 'Maintains billing continuity during internet disruptions.',
    capabilities: ['Local queue architecture (planned)', 'Conflict resolution strategy (planned)', 'Sync observability (planned)'],
    screenshot: 'tablet-optimized-mobile-pos',
    nextAction: 'Design event queue schema and sync reconciliation API contract.',
  },
];

export const launchPlan = [
  'Finish dashboard live data wiring',
  'Finish customer ledger UI',
  'Finish subscription enforcement',
  'Deploy staging environment',
  'Pilot with one real shop',
  'Observe and iterate rapidly',
];

export const targetStores = ['Tea shops', 'Bakeries', 'Mini supermarkets', 'Medical shops', 'Small retail chains', 'Mobile stores'];

export const platformMetrics = {
  overallReadiness: 78,
  securityLevel: 'High',
  launchStatus: 'Private pilot ready with next-layer work in progress',
};

export const stageOrder: ModuleStage[] = ['Ready', 'In Progress', 'Planned'];

export function getModuleBySlug(slug: string) {
  return platformModules.find((item) => item.slug === slug);
}

export function getStageCount(stage: ModuleStage) {
  return platformModules.filter((item) => item.stage === stage).length;
}
