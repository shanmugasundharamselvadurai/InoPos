'use server'

import { revalidatePath } from 'next/cache'

import { requireAuth } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type Segment = 'VIP' | 'Frequent' | 'At Risk' | 'New'

type CrmCustomer = {
    id: string
    name: string
    segment: Segment
    visits: number
    spend: number
    points: number
    credit: number
}

type Campaign = {
    id: string
    title: string
    audience: string
    channel: 'WhatsApp' | 'SMS' | 'Email'
    status: 'Draft' | 'Scheduled' | 'Active'
}

type CrmSnapshot = {
    customers: CrmCustomer[]
    campaigns: Campaign[]
}

type CreateCrmCampaignInput = {
    title: string
    channel: 'WhatsApp' | 'SMS' | 'Email'
    audience?: string
    status?: Campaign['status']
}

const CRM_CAMPAIGNS_TABLE = 'crm_campaigns'

export async function getCrmSnapshot(): Promise<ActionResponse<CrmSnapshot>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const [customersRes, salesRes, campaignsRes] = await Promise.all([
            supabase.from('customers').select('id,name,loyalty_points,credit_balance').eq('tenant_id', session.tenantId),
            supabase.from('sales').select('customer_id,total,created_at').eq('tenant_id', session.tenantId),
            supabase.from(CRM_CAMPAIGNS_TABLE).select('*').eq('tenant_id', session.tenantId).order('created_at', { ascending: false }),
        ])

        if (customersRes.error) throw customersRes.error
        if (salesRes.error) throw salesRes.error
        if (campaignsRes.error) {
            if (isMissingRelationError(campaignsRes.error)) {
                return { success: false, error: 'CRM campaign table is not deployed yet. Run supabase/crm-referral-integrations.sql first.' }
            }
            throw campaignsRes.error
        }

        const salesByCustomer = new Map<string, { visits: number; spend: number; lastAt: string | null }>()
        ;(salesRes.data ?? []).forEach((row) => {
            const customerId = String(row.customer_id ?? '')
            if (!customerId) return
            const current = salesByCustomer.get(customerId) ?? { visits: 0, spend: 0, lastAt: null }
            current.visits += 1
            current.spend += Number(row.total ?? 0)
            const createdAt = String(row.created_at ?? '')
            if (!current.lastAt || createdAt > current.lastAt) current.lastAt = createdAt
            salesByCustomer.set(customerId, current)
        })

        const now = new Date()
        const customers = ((customersRes.data ?? []) as Array<Record<string, unknown>>).map((row) => {
            const id = String(row.id)
            const sales = salesByCustomer.get(id) ?? { visits: 0, spend: 0, lastAt: null }
            const points = Number(row.loyalty_points ?? 0)
            const credit = Number(row.credit_balance ?? 0)
            const lastSaleDate = sales.lastAt ? new Date(sales.lastAt) : null
            const staleDays = lastSaleDate ? Math.floor((now.getTime() - lastSaleDate.getTime()) / (1000 * 60 * 60 * 24)) : 999

            return {
                id,
                name: String(row.name ?? 'Walk-in Customer'),
                segment: resolveSegment(sales.visits, sales.spend, staleDays),
                visits: sales.visits,
                spend: Number(sales.spend.toFixed(2)),
                points,
                credit,
            } satisfies CrmCustomer
        })

        const campaigns = ((campaignsRes.data ?? []) as Array<Record<string, unknown>>).map((row, index) => ({
            id: String(row.id ?? `crm-${index + 1}`),
            title: String(row.title ?? 'Campaign'),
            audience: String(row.audience_label ?? 'All customers'),
            channel:
                String(row.channel ?? 'WhatsApp') === 'SMS'
                    ? 'SMS'
                    : String(row.channel ?? 'WhatsApp') === 'Email'
                      ? 'Email'
                      : 'WhatsApp',
            status:
                String(row.status ?? 'Draft') === 'Active'
                    ? 'Active'
                    : String(row.status ?? 'Draft') === 'Scheduled'
                      ? 'Scheduled'
                      : 'Draft',
        })) satisfies Campaign[]

        return { success: true, data: { customers, campaigns } }
    } catch (error: unknown) {
        console.error('getCrmSnapshot error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to load CRM snapshot') }
    }
}

export async function createCrmCampaign(input: CreateCrmCampaignInput): Promise<ActionResponse<Campaign>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data, error } = await supabase
            .from(CRM_CAMPAIGNS_TABLE)
            .insert({
                tenant_id: session.tenantId,
                created_by: session.id,
                title: input.title,
                channel: input.channel,
                audience_label: input.audience ?? 'All customers',
                status: input.status ?? 'Draft',
            })
            .select('*')
            .single()

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: false, error: 'CRM campaign table is not deployed yet. Run the CRM migration first.' }
            }
            throw error
        }

        revalidatePath('/crm')
        return {
            success: true,
            data: {
                id: String(data.id),
                title: String(data.title ?? 'Campaign'),
                audience: String(data.audience_label ?? 'All customers'),
                channel:
                    String(data.channel ?? 'WhatsApp') === 'SMS'
                        ? 'SMS'
                        : String(data.channel ?? 'WhatsApp') === 'Email'
                          ? 'Email'
                          : 'WhatsApp',
                status:
                    String(data.status ?? 'Draft') === 'Active'
                        ? 'Active'
                        : String(data.status ?? 'Draft') === 'Scheduled'
                          ? 'Scheduled'
                          : 'Draft',
            },
        }
    } catch (error: unknown) {
        console.error('createCrmCampaign error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to create CRM campaign') }
    }
}

export async function updateCrmCampaignStatus(campaignId: string, status: Campaign['status']): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { error } = await supabase
            .from(CRM_CAMPAIGNS_TABLE)
            .update({
                status,
                updated_at: new Date().toISOString(),
            })
            .eq('id', campaignId)
            .eq('tenant_id', session.tenantId)

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: false, error: 'CRM campaign table is not deployed yet. Run the CRM migration first.' }
            }
            throw error
        }

        revalidatePath('/crm')
        return { success: true }
    } catch (error: unknown) {
        console.error('updateCrmCampaignStatus error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to update campaign status') }
    }
}

export async function nudgeAtRiskCustomers(pointsToAdd = 50): Promise<ActionResponse<{ updated: number }>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const [customersRes, salesRes] = await Promise.all([
            supabase.from('customers').select('id,loyalty_points').eq('tenant_id', session.tenantId),
            supabase.from('sales').select('customer_id,total,created_at').eq('tenant_id', session.tenantId),
        ])

        if (customersRes.error) throw customersRes.error
        if (salesRes.error) throw salesRes.error

        const salesByCustomer = new Map<string, { visits: number; spend: number; lastAt: string | null }>()
        ;(salesRes.data ?? []).forEach((row) => {
            const customerId = String(row.customer_id ?? '')
            if (!customerId) return
            const current = salesByCustomer.get(customerId) ?? { visits: 0, spend: 0, lastAt: null }
            current.visits += 1
            current.spend += Number(row.total ?? 0)
            const createdAt = String(row.created_at ?? '')
            if (!current.lastAt || createdAt > current.lastAt) current.lastAt = createdAt
            salesByCustomer.set(customerId, current)
        })

        const now = new Date()
        const targets = ((customersRes.data ?? []) as Array<Record<string, unknown>>).filter((row) => {
            const id = String(row.id ?? '')
            const sales = salesByCustomer.get(id) ?? { visits: 0, spend: 0, lastAt: null }
            const lastSaleDate = sales.lastAt ? new Date(sales.lastAt) : null
            const staleDays = lastSaleDate ? Math.floor((now.getTime() - lastSaleDate.getTime()) / (1000 * 60 * 60 * 24)) : 999
            return resolveSegment(sales.visits, sales.spend, staleDays) === 'At Risk'
        })

        let updated = 0
        for (const row of targets) {
            const currentPoints = Number(row.loyalty_points ?? 0)
            const { error } = await supabase
                .from('customers')
                .update({ loyalty_points: currentPoints + Math.max(0, pointsToAdd) })
                .eq('id', String(row.id))
                .eq('tenant_id', session.tenantId)
            if (!error) updated += 1
        }

        revalidatePath('/crm')
        revalidatePath('/customers')
        revalidatePath('/loyalty')
        return { success: true, data: { updated } }
    } catch (error: unknown) {
        console.error('nudgeAtRiskCustomers error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to nudge at-risk customers') }
    }
}

function resolveSegment(visits: number, spend: number, staleDays: number): Segment {
    if (visits >= 20 || spend >= 75000) return 'VIP'
    if (staleDays >= 45 && visits > 0) return 'At Risk'
    if (visits >= 8 || spend >= 20000) return 'Frequent'
    return 'New'
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}

function isMissingRelationError(error: unknown): boolean {
    const maybeCode = (error as { code?: string } | null)?.code
    return maybeCode === '42P01'
}
