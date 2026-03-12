'use server'

import { revalidatePath } from 'next/cache'

import { requireAuth, requireRole } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

export type LoyaltyRuleRow = {
    id: string
    title: string
    description: string
    active: boolean
    value: string
}

type LoyaltyRulesPayload = {
    rules: LoyaltyRuleRow[]
    backendReady: boolean
}

const TENANT_SETTINGS_TABLE = 'tenant_settings'

const DEFAULT_RULES: LoyaltyRuleRow[] = [
    { id: 'r1', title: 'Base earn rate', description: 'Points earned per purchase amount.', active: true, value: '1 point / ₹100' },
    { id: 'r2', title: 'Birthday bonus', description: 'Special points on birthday month bill.', active: true, value: '+500 points' },
    { id: 'r3', title: 'Referral reward', description: 'Reward for successful referral joins.', active: true, value: '+200 points' },
    { id: 'r4', title: 'Expiry policy', description: 'Auto-expire points after inactivity.', active: false, value: '180 days' },
]

export async function getLoyaltyRules(): Promise<ActionResponse<LoyaltyRulesPayload>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data, error } = await supabase
            .from(TENANT_SETTINGS_TABLE)
            .select('business_profile')
            .eq('tenant_id', session.tenantId)
            .maybeSingle()

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: true, data: { rules: DEFAULT_RULES, backendReady: false } }
            }
            throw error
        }

        const profile = (data?.business_profile as Record<string, unknown> | null) ?? null
        const storedRules = extractRules(profile?.loyaltyRules)
        return {
            success: true,
            data: {
                rules: mergeRules(storedRules),
                backendReady: true,
            },
        }
    } catch (error: unknown) {
        console.error('getLoyaltyRules error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to load loyalty rules') }
    }
}

export async function setLoyaltyRuleStatus(ruleId: string, active: boolean): Promise<ActionResponse> {
    try {
        const session = await requireRole(['owner', 'manager'])
        const supabase = await createClient()

        const { data, error } = await supabase
            .from(TENANT_SETTINGS_TABLE)
            .select('business_profile')
            .eq('tenant_id', session.tenantId)
            .maybeSingle()

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: false, error: 'Settings table missing. Run supabase/tenant-settings.sql and retry.' }
            }
            throw error
        }

        const profile = (data?.business_profile as Record<string, unknown> | null) ?? {}
        const currentRules = mergeRules(extractRules(profile.loyaltyRules))
        const nextRules = currentRules.map((rule) => (rule.id === ruleId ? { ...rule, active } : rule))
        const nextProfile = {
            ...profile,
            loyaltyRules: nextRules,
        }

        const { error: saveError } = await supabase
            .from(TENANT_SETTINGS_TABLE)
            .upsert(
                {
                    tenant_id: session.tenantId,
                    business_profile: nextProfile,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'tenant_id' }
            )

        if (saveError) {
            if (isMissingRelationError(saveError)) {
                return { success: false, error: 'Settings table missing. Run supabase/tenant-settings.sql and retry.' }
            }
            throw saveError
        }

        revalidatePath('/loyalty')
        revalidatePath('/settings')
        return { success: true }
    } catch (error: unknown) {
        console.error('setLoyaltyRuleStatus error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to update loyalty rule') }
    }
}

function extractRules(value: unknown): LoyaltyRuleRow[] {
    if (!Array.isArray(value)) return []
    return value
        .map((entry) => {
            const row = entry as Record<string, unknown>
            const id = String(row.id ?? '')
            if (!id) return null
            return {
                id,
                title: String(row.title ?? 'Rule'),
                description: String(row.description ?? ''),
                active: Boolean(row.active),
                value: String(row.value ?? ''),
            } satisfies LoyaltyRuleRow
        })
        .filter((row): row is LoyaltyRuleRow => Boolean(row))
}

function mergeRules(storedRules: LoyaltyRuleRow[]): LoyaltyRuleRow[] {
    const byId = new Map(storedRules.map((rule) => [rule.id, rule]))
    return DEFAULT_RULES.map((rule) => {
        const existing = byId.get(rule.id)
        return existing ? { ...rule, active: existing.active, value: existing.value || rule.value } : rule
    })
}

function isMissingRelationError(error: unknown): boolean {
    return (error as { code?: string } | null)?.code === '42P01'
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}
