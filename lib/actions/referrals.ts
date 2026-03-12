'use server'

import { revalidatePath } from 'next/cache'

import { requireAuth } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type ReferralStatus = 'Pending' | 'Joined' | 'Rewarded'

type Referral = {
    id: string
    referrer: string
    referralName: string
    source: 'WhatsApp' | 'SMS' | 'Direct Link'
    date: string
    purchaseValue: number
    reward: number
    status: ReferralStatus
}

type Campaign = {
    id: string
    name: string
    channel: 'WhatsApp' | 'SMS' | 'In-App'
    rewardType: string
    active: boolean
    sent: number
    conversions: number
}

type ReferralsSnapshot = {
    referrals: Referral[]
    campaigns: Campaign[]
}

type CreateReferralCampaignInput = {
    name: string
    channel: Campaign['channel']
    rewardType: string
}

const REFERRALS_TABLE = 'referrals'
const REFERRAL_CAMPAIGNS_TABLE = 'referral_campaigns'
const REFERRAL_SETTLEMENTS_TABLE = 'referral_reward_settlements'

export async function getReferralsSnapshot(): Promise<ActionResponse<ReferralsSnapshot>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const [customersRes, referralsRes, campaignsRes] = await Promise.all([
            supabase.from('customers').select('id,name').eq('tenant_id', session.tenantId).order('created_at', { ascending: true }),
            supabase.from(REFERRALS_TABLE).select('*').eq('tenant_id', session.tenantId).order('created_at', { ascending: false }),
            supabase.from(REFERRAL_CAMPAIGNS_TABLE).select('*').eq('tenant_id', session.tenantId).order('created_at', { ascending: false }),
        ])

        if (customersRes.error) throw customersRes.error
        if (referralsRes.error) {
            if (isMissingRelationError(referralsRes.error)) {
                return { success: false, error: 'Referrals table is not deployed yet. Run supabase/crm-referral-integrations.sql first.' }
            }
            throw referralsRes.error
        }
        if (campaignsRes.error) {
            if (isMissingRelationError(campaignsRes.error)) {
                return { success: false, error: 'Referral campaign table is not deployed yet. Run supabase/crm-referral-integrations.sql first.' }
            }
            throw campaignsRes.error
        }

        const customerNameById = new Map<string, string>()
        ;(customersRes.data ?? []).forEach((customer) => {
            customerNameById.set(String(customer.id), String(customer.name ?? 'Customer'))
        })

        const referrals = ((referralsRes.data ?? []) as Array<Record<string, unknown>>).map((row, index) => ({
            id: String(row.id ?? `ref-${index + 1}`),
            referrer: customerNameById.get(String(row.referrer_customer_id ?? '')) ?? String(row.referrer_name ?? 'Customer'),
            referralName: String(row.referred_name ?? 'Referral'),
            source:
                String(row.source ?? 'WhatsApp') === 'SMS'
                    ? 'SMS'
                    : String(row.source ?? 'WhatsApp') === 'Direct Link'
                      ? 'Direct Link'
                      : 'WhatsApp',
            date: String(row.created_at ?? new Date().toISOString()).slice(0, 10),
            purchaseValue: Number(row.purchase_value ?? 0),
            reward: Number(row.reward_amount ?? 0),
            status:
                String(row.status ?? 'Pending') === 'Rewarded'
                    ? 'Rewarded'
                    : String(row.status ?? 'Pending') === 'Joined'
                      ? 'Joined'
                      : 'Pending',
        })) satisfies Referral[]

        const campaigns = ((campaignsRes.data ?? []) as Array<Record<string, unknown>>).map((row, index) => ({
            id: String(row.id ?? `camp-${index + 1}`),
            name: String(row.name ?? 'Campaign'),
            channel:
                String(row.channel ?? 'WhatsApp') === 'SMS'
                    ? 'SMS'
                    : String(row.channel ?? 'WhatsApp') === 'In-App'
                      ? 'In-App'
                      : 'WhatsApp',
            rewardType: String(row.reward_type ?? '₹100 voucher'),
            active: Boolean(row.active ?? false),
            sent: Number(row.sent_count ?? 0),
            conversions: Number(row.conversion_count ?? 0),
        })) satisfies Campaign[]

        return { success: true, data: { referrals, campaigns } }
    } catch (error: unknown) {
        console.error('getReferralsSnapshot error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to load referrals snapshot') }
    }
}

export async function createReferralCampaign(input: CreateReferralCampaignInput): Promise<ActionResponse<Campaign>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data, error } = await supabase
            .from(REFERRAL_CAMPAIGNS_TABLE)
            .insert({
                tenant_id: session.tenantId,
                created_by: session.id,
                name: input.name,
                channel: input.channel,
                reward_type: input.rewardType,
                active: true,
                sent_count: 0,
                conversion_count: 0,
            })
            .select('*')
            .single()

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: false, error: 'Referral campaign table is not deployed yet. Run the referral migration first.' }
            }
            throw error
        }

        revalidatePath('/referrals')
        return {
            success: true,
            data: {
                id: String(data.id),
                name: String(data.name ?? input.name),
                channel:
                    String(data.channel ?? 'WhatsApp') === 'SMS'
                        ? 'SMS'
                        : String(data.channel ?? 'WhatsApp') === 'In-App'
                          ? 'In-App'
                          : 'WhatsApp',
                rewardType: String(data.reward_type ?? input.rewardType),
                active: Boolean(data.active ?? true),
                sent: Number(data.sent_count ?? 0),
                conversions: Number(data.conversion_count ?? 0),
            },
        }
    } catch (error: unknown) {
        console.error('createReferralCampaign error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to create referral campaign') }
    }
}

export async function toggleReferralCampaign(campaignId: string, active: boolean): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { error } = await supabase
            .from(REFERRAL_CAMPAIGNS_TABLE)
            .update({
                active,
                updated_at: new Date().toISOString(),
            })
            .eq('id', campaignId)
            .eq('tenant_id', session.tenantId)

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: false, error: 'Referral campaign table is not deployed yet. Run the referral migration first.' }
            }
            throw error
        }

        revalidatePath('/referrals')
        return { success: true }
    } catch (error: unknown) {
        console.error('toggleReferralCampaign error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to update referral campaign') }
    }
}

export async function settleReferralReward(referralId: string, rewardAmount?: number): Promise<ActionResponse<{ reward: number }>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data: referral, error: referralError } = await supabase
            .from(REFERRALS_TABLE)
            .select('*')
            .eq('tenant_id', session.tenantId)
            .eq('id', referralId)
            .single()

        if (referralError) {
            if (isMissingRelationError(referralError)) {
                return { success: false, error: 'Referrals table is not deployed yet. Run the referral migration first.' }
            }
            throw referralError
        }

        const currentStatus = String(referral.status ?? 'Pending')
        if (currentStatus === 'Rewarded') {
            return { success: true, data: { reward: Number(referral.reward_amount ?? rewardAmount ?? 0) } }
        }

        const reward = Math.max(0, Number(rewardAmount ?? referral.reward_amount ?? 0))
        const rewardPoints = Math.max(0, Math.round(Number(referral.reward_points ?? reward / 10)))

        const { error: updateError } = await supabase
            .from(REFERRALS_TABLE)
            .update({
                status: 'Rewarded',
                reward_amount: reward,
                reward_points: rewardPoints,
                rewarded_at: new Date().toISOString(),
            })
            .eq('id', referralId)
            .eq('tenant_id', session.tenantId)

        if (updateError) throw updateError

        const referrerCustomerId = String(referral.referrer_customer_id ?? '')
        if (referrerCustomerId) {
            const { data: customer, error: customerError } = await supabase
                .from('customers')
                .select('id,loyalty_points')
                .eq('tenant_id', session.tenantId)
                .eq('id', referrerCustomerId)
                .single()

            if (!customerError && customer) {
                const currentPoints = Number(customer.loyalty_points ?? 0)
                await supabase
                    .from('customers')
                    .update({ loyalty_points: currentPoints + rewardPoints })
                    .eq('tenant_id', session.tenantId)
                    .eq('id', referrerCustomerId)
            }
        }

        const settlementsInsert = await supabase.from(REFERRAL_SETTLEMENTS_TABLE).insert({
            tenant_id: session.tenantId,
            referral_id: referralId,
            settled_by: session.id,
            reward_amount: reward,
            reward_points: rewardPoints,
            notes: 'Reward settled from Referrals dashboard',
        })
        if (settlementsInsert.error) {
            if (isMissingRelationError(settlementsInsert.error)) {
                return { success: false, error: 'Referral settlement table is not deployed yet. Run supabase/crm-referral-integrations.sql first.' }
            }
            throw settlementsInsert.error
        }

        revalidatePath('/referrals')
        revalidatePath('/customers')
        revalidatePath('/loyalty')
        return { success: true, data: { reward } }
    } catch (error: unknown) {
        console.error('settleReferralReward error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to settle referral reward') }
    }
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}

function isMissingRelationError(error: unknown): boolean {
    const maybeCode = (error as { code?: string } | null)?.code
    return maybeCode === '42P01'
}
