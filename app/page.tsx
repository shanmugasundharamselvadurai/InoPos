const featureCards = [
  {
    title: 'Atomic POS Billing',
    description: 'Sale creation, payment capture, stock deduction, and loyalty updates in one transactional flow.',
  },
  {
    title: 'Split Payment Engine',
    description: 'Supports mixed tender combinations across cash, UPI, card, and credit.',
  },
  {
    title: 'Credit Accounting',
    description: 'Credit accumulation and settlement paths built into the core retail workflow.',
  },
  {
    title: 'Inventory Audit Trail',
    description: 'Movement tracking designed for reconciliation, shrinkage checks, and future analytics.',
  },
  {
    title: 'Multi-Branch Control',
    description: 'Tenant and branch-aware controls for growing retail operations.',
  },
  {
    title: 'Enterprise SaaS UI',
    description: 'A complete module-driven interface designed for day-to-day retail execution.',
  },
];

const pricing = [
  {
    name: 'Starter',
    price: 'Rs 0',
    note: 'For pilot and setup phase',
    bullets: ['Single branch', 'Core billing and inventory', 'Community support'],
  },
  {
    name: 'Growth',
    price: 'Rs 999',
    note: 'Most popular for active stores',
    bullets: ['Multi-branch enablement', 'Credit and loyalty workflows', 'Priority support'],
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    note: 'For chains and integrations',
    bullets: ['Advanced reporting', 'API and automation support', 'Dedicated onboarding'],
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-[#f4f5fb] via-white to-[#eef2ff]">
      <div className="mx-auto max-w-7xl px-6 py-8 lg:px-10 lg:py-10">
        <nav className="mb-6 flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-sm">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-xs font-black text-white">I</div>
            <p className="text-lg font-black tracking-tight text-slate-900">Inotech</p>
          </div>
          <div className="hidden items-center gap-6 text-sm font-semibold text-slate-500 md:flex">
            <a href="#features" className="hover:text-blue-700">
              Features
            </a>
            <a href="#pricing" className="hover:text-blue-700">
              Pricing
            </a>
            <a href="/platform" className="hover:text-blue-700">
              Platform
            </a>
          </div>
          <a href="/login" className="rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-white shadow-md shadow-blue-200">
            Start Free Trial
          </a>
        </nav>

        <header className="space-y-10 rounded-[2rem] bg-white/90 p-8 shadow-xl shadow-blue-100/60 ring-1 ring-blue-100 backdrop-blur lg:p-10">
          <div className="space-y-5 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-blue-600">INOTECH SmartPOS</p>
            <h1 className="text-4xl font-black tracking-tight text-slate-900 md:text-6xl">The OS for Modern Indian Retail</h1>
            <p className="mx-auto max-w-3xl text-base text-slate-600 md:text-lg">
              Multi-tenant cloud SaaS built for billing, inventory, CRM, credit, and branch-led retail operations.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <a
                href="/product-overview"
                className="rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                See Product Overview
              </a>
              <a
                href="/platform"
                className="rounded-full border border-blue-300 bg-blue-50 px-6 py-3 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
              >
                Open Platform App
              </a>
              <a
                href="/login"
                className="rounded-full border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700"
              >
                Open Login
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-center text-xs font-semibold uppercase tracking-[0.12em] text-slate-400 sm:grid-cols-4">
            <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">Built for RetailOps</span>
            <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">Multi-tenant SaaS</span>
            <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">Split Payments</span>
            <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">Credit Engine</span>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
            <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-full bg-rose-400" />
                  <div className="h-3 w-3 rounded-full bg-amber-400" />
                  <div className="h-3 w-3 rounded-full bg-emerald-400" />
                  <div className="ml-3 h-6 flex-1 rounded-lg bg-white shadow-inner" />
                </div>
              </div>
              <div className="p-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Sales Overview</p>
                    <div className="mt-3 h-28 rounded-xl bg-gradient-to-tr from-blue-600/20 via-blue-50 to-white" />
                    <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-xl bg-slate-50 p-2">
                        <p className="font-semibold text-slate-900">Rs 98k</p>
                        <p className="text-slate-500">Today</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2">
                        <p className="font-semibold text-slate-900">412</p>
                        <p className="text-slate-500">Bills</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2">
                        <p className="font-semibold text-slate-900">4.8%</p>
                        <p className="text-slate-500">Growth</p>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Branch Performance</p>
                    <div className="mt-3 space-y-3">
                      {['Main POS', 'Outlet 2', 'Outlet 3'].map((label, index) => (
                        <div key={label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs text-slate-600">
                            <span className="font-semibold text-slate-900">{label}</span>
                            <span>Rs {(82 - index * 12).toFixed(0)}k</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100">
                            <div className="h-2 rounded-full bg-blue-600" style={{ width: `${88 - index * 14}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 rounded-xl bg-blue-600 px-4 py-3 text-xs font-semibold text-white">
                      Real-time metrics, audit-ready flows.
                    </div>
                  </div>
                </div>
              </div>
            </article>

            <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">POS Terminal</p>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-2 gap-4">
                  {[
                    { name: 'Cappuccino', price: '4.50', tone: 'from-slate-900 to-slate-700' },
                    { name: 'Berry Muffin', price: '3.20', tone: 'from-rose-500 to-rose-300' },
                    { name: 'Classic Burger', price: '12.99', tone: 'from-amber-500 to-amber-300' },
                    { name: 'Avo Toast', price: '8.50', tone: 'from-emerald-500 to-emerald-300' },
                  ].map((item, index) => (
                    <div key={`${item.name}-${index}`} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                      <div className={`aspect-square rounded-2xl bg-gradient-to-br ${item.tone}`} />
                      <p className="mt-3 text-sm font-semibold text-slate-900">{item.name}</p>
                      <p className="text-sm font-bold text-blue-600">${item.price}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                    <span>Total</span>
                    <span className="text-slate-900">$29.27</span>
                  </div>
                  <button className="mt-3 h-12 w-full rounded-2xl bg-blue-600 text-sm font-semibold text-white">
                    Place Order →
                  </button>
                </div>
              </div>
            </article>
          </div>
        </header>

        <section id="features" className="mt-12 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {featureCards.map((feature) => (
            <article key={feature.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">{feature.title}</h2>
              <p className="mt-2 text-sm text-slate-600">{feature.description}</p>
            </article>
          ))}
        </section>

        <section id="pricing" className="mt-12 rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm lg:p-10">
          <div className="space-y-2 text-center">
            <h3 className="text-3xl font-black tracking-tight text-slate-900">Simple, Transparent Pricing</h3>
            <p className="text-slate-600">Scale from pilot to enterprise without changing the product foundation.</p>
          </div>

          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            {pricing.map((plan, index) => (
              <article
                key={`${plan.name}-${index}`}
                className={`rounded-2xl border p-6 ${
                  index === 1 ? 'border-blue-500 bg-blue-600 text-white shadow-xl shadow-blue-200' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <h4 className="text-lg font-bold">{plan.name}</h4>
                <p className="mt-3 text-3xl font-black">{plan.price}</p>
                <p className={`mt-1 text-sm ${index === 1 ? 'text-blue-100' : 'text-slate-500'}`}>{plan.note}</p>
                <ul className="mt-4 space-y-2 text-sm">
                  {plan.bullets.map((bullet, bulletIndex) => (
                    <li key={`${plan.name}-bullet-${bulletIndex}`}>• {bullet}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-12 rounded-3xl bg-blue-600 px-8 py-10 text-center text-white shadow-2xl shadow-blue-300/60">
          <h4 className="text-2xl font-black md:text-3xl">Ready to run a private pilot launch?</h4>
          <p className="mt-2 text-blue-100">Finalize dashboard data wiring and onboard your first live store.</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <a
              href="/product-overview"
              className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
            >
              Review Full Roadmap
            </a>
            <a
              href="/login"
              className="rounded-full border border-white/60 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Start with SmartPOS
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}
