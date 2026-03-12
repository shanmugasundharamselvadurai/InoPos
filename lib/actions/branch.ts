 'use server'

import { revalidatePath } from 'next/cache'

import { requireAuth, requireRole } from '@/lib/auth/session'
import { PLAN_BRANCH_LIMITS } from '@/lib/data/plan-limits'
import { createClient } from '@/lib/supabase/server'

export interface ActionResponse<T = unknown> {
    success: boolean
    data?: T
    error?: string
}

type BranchStatus = 'Active' | 'Pending Setup' | 'Paused'
type FilingStatus = 'Filed' | 'Due Soon' | 'Overdue'

type CreateBranchInput = {
    name: string
    address?: string
    code?: string
    city?: string
    manager?: string
    gstin?: string
}

type BranchProfilePatch = Partial<{
    name: string
    address: string
    code: string
    city: string
    manager: string
    status: BranchStatus
    is_primary: boolean
    setup_progress: number
    gstin: string
    filing_status: FilingStatus
    terminals: number
    metadata: Record<string, unknown>
}>

const BRANCH_PROFILES_TABLE = 'branch_profiles'

export async function getBranches(): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()
        const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()

        const [branchesRes, profilesRes, usersRes, salesRes] = await Promise.all([
            supabase
                .from('branches')
                .select('id,name,address,created_at')
                .eq('tenant_id', session.tenantId)
                .order('created_at', { ascending: false }),
            getOptionalRows(
                supabase
                    .from(BRANCH_PROFILES_TABLE)
                    .select('*')
                    .eq('tenant_id', session.tenantId)
            ),
            supabase.from('users').select('id,branch_id').eq('tenant_id', session.tenantId),
            supabase
                .from('sales')
                .select('branch_id,total,created_at')
                .eq('tenant_id', session.tenantId)
                .gte('created_at', monthStart),
        ])

        if (branchesRes.error) throw branchesRes.error
        if (usersRes.error) throw usersRes.error
        if (salesRes.error) throw salesRes.error

        const profilesByBranchId = new Map<string, Record<string, unknown>>()
        profilesRes.rows.forEach((row) => {
            profilesByBranchId.set(String(row.branch_id ?? ''), row)
        })

        const staffCountByBranchId = new Map<string, number>()
        ;((usersRes.data ?? []) as Array<Record<string, unknown>>).forEach((row) => {
            const branchId = String(row.branch_id ?? '')
            if (!branchId) return
            staffCountByBranchId.set(branchId, (staffCountByBranchId.get(branchId) ?? 0) + 1)
        })

        const salesByBranchId = new Map<string, number>()
        ;((salesRes.data ?? []) as Array<Record<string, unknown>>).forEach((row) => {
            const branchId = String(row.branch_id ?? '')
            if (!branchId) return
            salesByBranchId.set(branchId, (salesByBranchId.get(branchId) ?? 0) + Number(row.total ?? 0))
        })

        const data = ((branchesRes.data ?? []) as Array<Record<string, unknown>>).map((row, index) => {
            const branchId = String(row.id ?? '')
            const profile = profilesByBranchId.get(branchId)
            const address = String(row.address ?? 'Address pending')

            return {
                id: branchId,
                name: String(row.name ?? 'Branch'),
                address,
                code: String(profile?.code ?? `BR-${String(index + 1).padStart(3, '0')}`),
                city: String(profile?.city ?? inferCityFromAddress(address)),
                manager: String(profile?.manager ?? 'Unassigned'),
                terminals: Number(profile?.terminals ?? 1),
                staff_count: Number(staffCountByBranchId.get(branchId) ?? 0),
                monthly_sales: Number((salesByBranchId.get(branchId) ?? 0).toFixed(2)),
                status: normalizeBranchStatus(profile?.status),
                is_primary: Boolean(profile?.is_primary ?? index === 0),
                setup_progress: Number(profile?.setup_progress ?? 100),
                gstin: String(profile?.gstin ?? 'GSTIN Pending'),
                filing_status: normalizeFilingStatus(profile?.filing_status),
                backend_profile_ready: profilesRes.available,
            }
        })

        return { success: true, data }
    } catch (error: unknown) {
        console.error('getBranches error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch branches') }
    }
}

export async function createBranch(data: CreateBranchInput): Promise<ActionResponse> {
    try {
        const session = await requireRole(['owner'])
        const supabase = await createClient()

        const { data: tenant, error: tenantError } = await supabase
            .from('tenants')
            .select('plan')
            .eq('id', session.tenantId)
            .single()
        if (tenantError) throw tenantError

        const plan = String(tenant.plan ?? 'starter')
        const limit = PLAN_BRANCH_LIMITS[plan as keyof typeof PLAN_BRANCH_LIMITS] ?? PLAN_BRANCH_LIMITS.starter

        const { count, error: countError } = await supabase
            .from('branches')
            .select('id', { count: 'exact', head: true })
            .eq('tenant_id', session.tenantId)
        if (countError) throw countError

        if ((count || 0) >= limit) {
            return {
                success: false,
                error: `Branch limit reached for your ${plan} plan (${limit} maximum). Please upgrade your plan to add more branches.`,
            }
        }

        const { data: branch, error: createError } = await supabase
            .from('branches')
            .insert({
                tenant_id: session.tenantId,
                name: data.name,
                address: data.address ?? null,
            })
            .select('id,name,address')
            .single()

        if (createError) throw createError

        const profileInsert = await supabase.from(BRANCH_PROFILES_TABLE).insert({
            tenant_id: session.tenantId,
            branch_id: branch.id,
            code: (data.code ?? '').trim() || null,
            city: (data.city ?? '').trim() || null,
            manager: (data.manager ?? '').trim() || null,
            status: 'Pending Setup',
            is_primary: false,
            setup_progress: 25,
            gstin: (data.gstin ?? '').trim() || null,
            filing_status: 'Due Soon',
            terminals: 1,
        })

        if (profileInsert.error && !isMissingRelationError(profileInsert.error)) {
            throw profileInsert.error
        }

        revalidatePath('/branches')
        return { success: true, data: branch }
    } catch (error: unknown) {
        console.error('createBranch error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to create branch') }
    }
}

export async function updateBranchProfile(branchId: string, patch: BranchProfilePatch): Promise<ActionResponse> {
    try {
        const session = await requireRole(['owner', 'manager'])
        const supabase = await createClient()

        const { data: branch, error: branchError } = await supabase
            .from('branches')
            .select('id')
            .eq('tenant_id', session.tenantId)
            .eq('id', branchId)
            .single()

        if (branchError || !branch) {
            return { success: false, error: 'Branch not found for current tenant.' }
        }

        const branchCorePatch: Record<string, unknown> = {}
        if (typeof patch.name === 'string') branchCorePatch.name = patch.name
        if (typeof patch.address === 'string') branchCorePatch.address = patch.address

        if (Object.keys(branchCorePatch).length > 0) {
            const { error: branchUpdateError } = await supabase
                .from('branches')
                .update(branchCorePatch)
                .eq('tenant_id', session.tenantId)
                .eq('id', branchId)

            if (branchUpdateError) throw branchUpdateError
        }

        if (patch.is_primary) {
            const clearError = await supabase
                .from(BRANCH_PROFILES_TABLE)
                .update({ is_primary: false })
                .eq('tenant_id', session.tenantId)

            if (clearError.error) {
                if (isMissingRelationError(clearError.error)) {
                    return { success: false, error: 'Branch profile table is missing. Run branch-profiles SQL first.' }
                }
                throw clearError.error
            }
        }

        const payload: Record<string, unknown> = {
            tenant_id: session.tenantId,
            branch_id: branchId,
            updated_at: new Date().toISOString(),
        }

        if (typeof patch.code === 'string') payload.code = patch.code
        if (typeof patch.city === 'string') payload.city = patch.city
        if (typeof patch.manager === 'string') payload.manager = patch.manager
        if (typeof patch.status === 'string') payload.status = patch.status
        if (typeof patch.is_primary === 'boolean') payload.is_primary = patch.is_primary
        if (typeof patch.setup_progress === 'number') payload.setup_progress = Math.max(0, Math.min(100, patch.setup_progress))
        if (typeof patch.gstin === 'string') payload.gstin = patch.gstin
        if (typeof patch.filing_status === 'string') payload.filing_status = patch.filing_status
        if (typeof patch.terminals === 'number') payload.terminals = Math.max(1, Math.round(patch.terminals))
        if (patch.metadata && typeof patch.metadata === 'object') payload.metadata = patch.metadata

        const { error: upsertError } = await supabase.from(BRANCH_PROFILES_TABLE).upsert(payload, { onConflict: 'branch_id' })
        if (upsertError) {
            if (isMissingRelationError(upsertError)) {
                return { success: false, error: 'Branch profile table is missing. Run branch-profiles SQL first.' }
            }
            throw upsertError
        }

        revalidatePath('/branches')
        return { success: true }
    } catch (error: unknown) {
        console.error('updateBranchProfile error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to update branch profile') }
    }
}

function normalizeBranchStatus(value: unknown): BranchStatus {
    const text = String(value ?? '')
    if (text === 'Paused') return 'Paused'
    if (text === 'Pending Setup') return 'Pending Setup'
    return 'Active'
}

function normalizeFilingStatus(value: unknown): FilingStatus {
    const text = String(value ?? '')
    if (text === 'Filed') return 'Filed'
    if (text === 'Overdue') return 'Overdue'
    return 'Due Soon'
}

function inferCityFromAddress(address: string): string {
    const parts = address.split(',').map((part) => part.trim()).filter(Boolean)
    return parts[parts.length - 1] ?? 'Unknown'
}

function isMissingRelationError(error: unknown): boolean {
    const maybeCode = (error as { code?: string } | null)?.code
    return maybeCode === '42P01'
}

async function getOptionalRows(
    queryPromise: PromiseLike<{ data: unknown[] | null; error: { code?: string } | null }>
): Promise<{ rows: Array<Record<string, unknown>>; available: boolean }> {
    const { data, error } = await queryPromise
    if (error) {
        if (isMissingRelationError(error)) return { rows: [], available: false }
        throw error
    }
    return { rows: (data ?? []) as Array<Record<string, unknown>>, available: true }
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}
