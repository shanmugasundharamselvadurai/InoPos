'use server'

import { revalidatePath } from 'next/cache'

import { requireAuth, requireRole } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type PlanId = 'starter' | 'growth' | 'pro'

type SubscriptionOverview = {
    plan: PlanId
    status: string
    expiresAt: string | null
    branchUsage: number
    staffUsage: number
}

type BillingInvoice = {
    id: string
    date: string
    amount: number
    status: 'Paid' | 'Pending'
    method: 'Card' | 'UPI' | 'Bank'
}

const PLAN_AMOUNT: Record<string, number> = {
    starter: 0,
    growth: 999,
    pro: 2499,
    enterprise: 9999,
}

export async function getSubscriptionOverview(): Promise<ActionResponse<SubscriptionOverview>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const [tenantRes, subRes, branchRes, staffRes] = await Promise.all([
            supabase.from('tenants').select('plan').eq('id', session.tenantId).single(),
            supabase
                .from('subscriptions')
                .select('plan,status,expires_at')
                .eq('tenant_id', session.tenantId)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle(),
            supabase.from('branches').select('id', { count: 'exact' }).eq('tenant_id', session.tenantId),
            supabase.from('users').select('id', { count: 'exact' }).eq('tenant_id', session.tenantId),
        ])

        if (tenantRes.error) throw tenantRes.error
        if (subRes.error) throw subRes.error
        if (branchRes.error) throw branchRes.error
        if (staffRes.error) throw staffRes.error

        const planValue = String(subRes.data?.plan ?? tenantRes.data?.plan ?? 'starter').toLowerCase()
        const plan: PlanId = planValue === 'pro' || planValue === 'growth' || planValue === 'starter' ? (planValue as PlanId) : 'starter'

        return {
            success: true,
            data: {
                plan,
                status: String(subRes.data?.status ?? 'active'),
                expiresAt: subRes.data?.expires_at ?? null,
                branchUsage: Number(branchRes.count ?? 0),
                staffUsage: Number(staffRes.count ?? 0),
            },
        }
    } catch (error: unknown) {
        console.error('getSubscriptionOverview error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch subscription overview') }
    }
}

export async function getBillingHistory(limit = 12): Promise<ActionResponse<BillingInvoice[]>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const normalizedLimit = Math.max(1, Math.min(24, Math.trunc(limit)))
        const { data, error } = await supabase
            .from('subscriptions')
            .select('id,plan,status,created_at')
            .eq('tenant_id', session.tenantId)
            .order('created_at', { ascending: false })
            .limit(normalizedLimit)

        if (error) throw error

        const invoices = ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
            const plan = String(row.plan ?? 'starter').toLowerCase()
            const statusText = String(row.status ?? 'active').toLowerCase()

            return {
                id: `INV-${String(row.id ?? '').replace(/-/g, '').slice(0, 8).toUpperCase() || '00000000'}`,
                date: String(row.created_at ?? new Date().toISOString()),
                amount: PLAN_AMOUNT[plan] ?? PLAN_AMOUNT.starter,
                status: statusText === 'active' || statusText === 'paid' ? ('Paid' as const) : ('Pending' as const),
                method: 'Card' as const,
            }
        })

        return { success: true, data: invoices }
    } catch (error: unknown) {
        console.error('getBillingHistory error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch billing history') }
    }
}

export async function switchSubscriptionPlan(plan: PlanId): Promise<ActionResponse> {
    try {
        const session = await requireRole(['owner'])
        const supabase = await createClient()

        const expiresAt = new Date()
        expiresAt.setMonth(expiresAt.getMonth() + 1)

        const { error: subError } = await supabase.from('subscriptions').insert({
            tenant_id: session.tenantId,
            plan,
            status: 'active',
            expires_at: expiresAt.toISOString(),
        })
        if (subError) throw subError

        const { error: tenantError } = await supabase
            .from('tenants')
            .update({ plan })
            .eq('id', session.tenantId)
        if (tenantError) throw tenantError

        revalidatePath('/subscription')
        revalidatePath('/branches')
        return { success: true }
    } catch (error: unknown) {
        console.error('switchSubscriptionPlan error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to switch plan') }
    }
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}
