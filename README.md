# INOTECH SmartPOS

Multi-tenant SaaS Point of Sale System built with Next.js 16, TypeScript, Tailwind CSS, and Supabase.

## Project Structure

```
inotech-smartpos/
├── app/                      # Next.js App Router
│   ├── (auth)/              # Auth routes (login, register)
│   ├── (dashboard)/         # Protected dashboard routes
│   ├── layout.tsx           # Root layout
│   └── globals.css          # Global styles
├── components/              # React components
│   ├── ui/                  # Reusable UI components
│   ├── layout/              # Layout components (sidebar, navbar)
│   └── features/            # Feature-specific components
├── lib/                     # Utility libraries
│   ├── supabase/           # Supabase client configuration
│   └── utils.ts            # Helper functions
├── types/                   # TypeScript type definitions
│   └── database.ts         # Database schema types
├── hooks/                   # Custom React hooks
├── public/                  # Static assets
│   ├── icons/              # PWA icons
│   ├── images/             # Images
│   └── manifest.json       # PWA manifest
└── proxy.ts                # Supabase auth/session proxy

```

## Tech Stack

- **Frontend**: Next.js 16 (App Router), React, TypeScript
- **Styling**: Tailwind CSS
- **Backend**: Supabase (PostgreSQL, Auth, Storage)
- **PWA**: next-pwa

## Multi-Tenant Architecture

This application uses a multi-tenant architecture where:
- Each business is a separate tenant
- All data tables include `tenant_id` for isolation
- Row Level Security (RLS) enforces tenant boundaries
- Users belong to a single tenant

## Getting Started

1. Install dependencies:
```bash
npm install
```

2. Configure environment variables:
```bash
cp .env.local.example .env.local
# Edit .env.local with your Supabase credentials
```

3. Run the development server:
```bash
npm run dev
```

4. Open [http://localhost:3000](http://localhost:3000)
5. Product overview and design library: [http://localhost:3000/product-overview](http://localhost:3000/product-overview)
6. Platform module web app: [http://localhost:3000/platform](http://localhost:3000/platform)

## Environment Variables

Required environment variables in `.env.local`:

- `NEXT_PUBLIC_SUPABASE_URL`: Your Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Your Supabase anonymous key
- `NEXT_PUBLIC_APP_URL`: Application URL (http://localhost:3000 for development)

## Design System

The design system is locked and follows the approved UI screens:

- **Primary Color**: Blue (#3B82F6)
- **Border Radius**: Cards (12px), Buttons (10px), Inputs (8px)
- **Spacing**: 8px grid system
- **Shadows**: Card (subtle), Modal (medium)

**DO NOT modify the design tokens in `tailwind.config.ts`**

## Next Steps

1. Set up Supabase project
2. Design multi-tenant database schema
3. Implement authentication flow
4. Build UI components matching design screens
# inoPos
