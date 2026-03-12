'use server'

import { revalidatePath } from 'next/cache'

import { requireAuth, requireRole } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type AdminSettingsOverview = {
    tenantName: string
    plan: string
    branchCount: number
    staffCount: number
    primaryBranchName: string
}

type TenantSettingsSnapshot = {
    businessProfile: Record<string, unknown> | null
    branchSettings: Record<string, unknown> | null
    rbacDefaults: Record<string, unknown> | null
    auditPrefs: Record<string, unknown> | null
    subscriptionPrefs: Record<string, unknown> | null
    devices: Array<Record<string, unknown>> | null
}

type TenantSettingsPatch = Partial<{
    businessProfile: Record<string, unknown>
    branchSettings: Record<string, unknown>
    rbacDefaults: Record<string, unknown>
    auditPrefs: Record<string, unknown>
    subscriptionPrefs: Record<string, unknown>
    devices: Array<Record<string, unknown>>
}>

const TENANT_SETTINGS_TABLE = 'tenant_settings'

export async function getAdminSettingsOverview(): Promise<ActionResponse<AdminSettingsOverview>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const [tenantRes, subRes, branchesRes, usersRes] = await Promise.all([
            supabase.from('tenants').select('name,plan').eq('id', session.tenantId).single(),
            supabase
                .from('subscriptions')
                .select('plan')
                .eq('tenant_id', session.tenantId)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle(),
            supabase.from('branches').select('id,name', { count: 'exact' }).eq('tenant_id', session.tenantId).order('created_at', { ascending: true }),
            supabase.from('users').select('id', { count: 'exact' }).eq('tenant_id', session.tenantId),
        ])

        if (tenantRes.error) throw tenantRes.error
        if (subRes.error) throw subRes.error
        if (branchesRes.error) throw branchesRes.error
        if (usersRes.error) throw usersRes.error

        return {
            success: true,
            data: {
                tenantName: String(tenantRes.data?.name ?? 'INOTECH SmartPOS Pvt Ltd'),
                plan: String(subRes.data?.plan ?? tenantRes.data?.plan ?? 'starter'),
                branchCount: Number(branchesRes.count ?? 0),
                staffCount: Number(usersRes.count ?? 0),
                primaryBranchName: String((branchesRes.data ?? [])[0]?.name ?? 'Main Branch'),
            },
        }
    } catch (error: unknown) {
        console.error('getAdminSettingsOverview error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch settings overview') }
    }
}

export async function updateBusinessName(legalName: string): Promise<ActionResponse> {
    try {
        const session = await requireRole(['owner', 'manager'])
        const supabase = await createClient()

        const { error } = await supabase.from('tenants').update({ name: legalName }).eq('id', session.tenantId)
        if (error) throw error

        revalidatePath('/settings')
        return { success: true }
    } catch (error: unknown) {
        console.error('updateBusinessName error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to update business name') }
    }
}

export async function getAdminPreferenceSettings(): Promise<ActionResponse<TenantSettingsSnapshot>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data, error } = await supabase
            .from(TENANT_SETTINGS_TABLE)
            .select('business_profile,branch_settings,rbac_defaults,audit_prefs,subscription_prefs,devices')
            .eq('tenant_id', session.tenantId)
            .maybeSingle()

        if (error) {
            if (isMissingRelationError(error)) {
                return {
                    success: true,
                    data: {
                        businessProfile: null,
                        branchSettings: null,
                        rbacDefaults: null,
                        auditPrefs: null,
                        subscriptionPrefs: null,
                        devices: null,
                    },
                }
            }
            throw error
        }

        return {
            success: true,
            data: {
                businessProfile: (data?.business_profile as Record<string, unknown> | null) ?? null,
                branchSettings: (data?.branch_settings as Record<string, unknown> | null) ?? null,
                rbacDefaults: (data?.rbac_defaults as Record<string, unknown> | null) ?? null,
                auditPrefs: (data?.audit_prefs as Record<string, unknown> | null) ?? null,
                subscriptionPrefs: (data?.subscription_prefs as Record<string, unknown> | null) ?? null,
                devices: (data?.devices as Array<Record<string, unknown>> | null) ?? null,
            },
        }
    } catch (error: unknown) {
        console.error('getAdminPreferenceSettings error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch settings preferences') }
    }
}

export async function saveAdminPreferenceSettings(patch: TenantSettingsPatch): Promise<ActionResponse> {
    try {
        const session = await requireRole(['owner', 'manager'])
        const supabase = await createClient()

        const payload: Record<string, unknown> = {
            tenant_id: session.tenantId,
            updated_at: new Date().toISOString(),
        }

        if (patch.businessProfile) payload.business_profile = patch.businessProfile
        if (patch.branchSettings) payload.branch_settings = patch.branchSettings
        if (patch.rbacDefaults) payload.rbac_defaults = patch.rbacDefaults
        if (patch.auditPrefs) payload.audit_prefs = patch.auditPrefs
        if (patch.subscriptionPrefs) payload.subscription_prefs = patch.subscriptionPrefs
        if (patch.devices) payload.devices = patch.devices

        const { error } = await supabase.from(TENANT_SETTINGS_TABLE).upsert(payload, { onConflict: 'tenant_id' })
        if (error) {
            if (isMissingRelationError(error)) {
                return { success: false, error: 'Settings table missing. Run supabase/tenant-settings.sql once and retry.' }
            }
            throw error
        }

        revalidatePath('/settings')
        return { success: true }
    } catch (error: unknown) {
        console.error('saveAdminPreferenceSettings error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to save settings preferences') }
    }
}

function isMissingRelationError(error: unknown): boolean {
    return (error as { code?: string } | null)?.code === '42P01'
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}
