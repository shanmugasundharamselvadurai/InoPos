'use server'

import { revalidatePath } from 'next/cache'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'crypto'

import { requireAuth, requireRole } from '@/lib/auth/session'
import { PLAN_STAFF_LIMITS } from '@/lib/data/plan-limits'
import { getSupabaseUrl } from '@/lib/supabase/env'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type StaffRoleLabel = 'Owner' | 'Manager' | 'Cashier' | 'Inventory'
type StaffStatusLabel = 'Active' | 'On Leave' | 'Inactive' | 'Invited'
type StaffRoleDb = 'owner' | 'manager' | 'cashier' | 'inventory'
type StaffStatusDb = 'active' | 'on_leave' | 'inactive'

type PermissionKey = 'view' | 'create' | 'edit' | 'approve' | 'export'
type PermissionRow = {
    module: string
    view: boolean
    create: boolean
    edit: boolean
    approve: boolean
    export: boolean
}

type PermissionMatrix = Record<StaffRoleLabel, PermissionRow[]>

type UpdateStaffInput = Partial<{
    role: 'owner' | 'manager' | 'cashier' | 'inventory'
    branch_id: string | null
    status: Exclude<StaffStatusLabel, 'Invited'>
    shift_label: string
    full_name: string
    phone: string
    email: string
}>

type CreateStaffProfileInput = {
    name: string
    role: StaffRoleLabel
    branch?: string
    branchId?: string | null
    phone?: string
    email?: string
}

const STAFF_INVITATIONS_TABLE = 'staff_invitations'
const STAFF_PROFILES_TABLE = 'staff_profiles'
const STAFF_RBAC_TABLE = 'staff_role_permissions'

const DEFAULT_PERMISSION_MATRIX: PermissionMatrix = {
    Owner: [
        { module: 'Dashboard', view: true, create: true, edit: true, approve: true, export: true },
        { module: 'POS Sales', view: true, create: true, edit: true, approve: true, export: true },
        { module: 'Inventory', view: true, create: true, edit: true, approve: true, export: true },
        { module: 'Customers', view: true, create: true, edit: true, approve: true, export: true },
        { module: 'Reports', view: true, create: true, edit: true, approve: true, export: true },
        { module: 'Settings', view: true, create: true, edit: true, approve: true, export: true },
    ],
    Manager: [
        { module: 'Dashboard', view: true, create: false, edit: false, approve: false, export: true },
        { module: 'POS Sales', view: true, create: true, edit: true, approve: true, export: true },
        { module: 'Inventory', view: true, create: true, edit: true, approve: true, export: true },
        { module: 'Customers', view: true, create: true, edit: true, approve: false, export: true },
        { module: 'Reports', view: true, create: false, edit: false, approve: false, export: true },
        { module: 'Settings', view: true, create: false, edit: true, approve: false, export: false },
    ],
    Cashier: [
        { module: 'Dashboard', view: true, create: false, edit: false, approve: false, export: false },
        { module: 'POS Sales', view: true, create: true, edit: true, approve: false, export: false },
        { module: 'Inventory', view: true, create: false, edit: false, approve: false, export: false },
        { module: 'Customers', view: true, create: true, edit: false, approve: false, export: false },
        { module: 'Reports', view: false, create: false, edit: false, approve: false, export: false },
        { module: 'Settings', view: false, create: false, edit: false, approve: false, export: false },
    ],
    Inventory: [
        { module: 'Dashboard', view: true, create: false, edit: false, approve: false, export: false },
        { module: 'POS Sales', view: true, create: false, edit: false, approve: false, export: false },
        { module: 'Inventory', view: true, create: true, edit: true, approve: true, export: true },
        { module: 'Customers', view: false, create: false, edit: false, approve: false, export: false },
        { module: 'Reports', view: true, create: false, edit: false, approve: false, export: true },
        { module: 'Settings', view: false, create: false, edit: false, approve: false, export: false },
    ],
}

export async function getStaffDirectory(): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const [usersRes, branchesRes, invitesRes, profilesRes] = await Promise.all([
            supabase
                .from('users')
                .select('id,role,branch_id,created_at')
                .eq('tenant_id', session.tenantId)
                .order('created_at', { ascending: false }),
            supabase.from('branches').select('id,name').eq('tenant_id', session.tenantId),
            getOptionalRows(
                supabase
                    .from(STAFF_INVITATIONS_TABLE)
                    .select('id,full_name,email,phone,invited_role,branch_id,status,sent_at,created_at,auth_user_id')
                    .eq('tenant_id', session.tenantId)
                    .order('created_at', { ascending: false })
            ),
            getOptionalRows(
                supabase
                    .from(STAFF_PROFILES_TABLE)
                    .select('user_id,full_name,email,phone,status,shift_label,today_sales,tickets,last_active_at,created_at')
                    .eq('tenant_id', session.tenantId)
            ),
        ])

        if (usersRes.error) throw usersRes.error
        if (branchesRes.error) throw branchesRes.error

        const branchNameById = new Map<string, string>()
        ;(branchesRes.data ?? []).forEach((branch) => {
            branchNameById.set(String(branch.id), String(branch.name))
        })

        const profileByUserId = new Map<string, Record<string, unknown>>()
        profilesRes.rows.forEach((row) => {
            profileByUserId.set(String(row.user_id ?? ''), row)
        })

        const users = (usersRes.data ?? []) as Array<Record<string, unknown>>
        const userIdSet = new Set<string>()
        users.forEach((row) => userIdSet.add(String(row.id ?? '')))

        // Seed staff_profiles rows for existing users so status/shift updates can be persisted.
        // Safe to run repeatedly; skipped if staff_profiles table is missing in current env.
        if (profilesRes.available) {
            const missingUserIds = users
                .map((row) => String(row.id ?? ''))
                .filter((userId) => userId && !profileByUserId.has(userId))

            if (missingUserIds.length > 0) {
                const nowIso = new Date().toISOString()
                const seedRows = missingUserIds.map((userId) => ({
                    tenant_id: session.tenantId,
                    user_id: userId,
                    status: 'active',
                    shift_label: '09:00 AM - 06:00 PM',
                    updated_at: nowIso,
                }))

                const seedRes = await supabase.from(STAFF_PROFILES_TABLE).upsert(seedRows, { onConflict: 'user_id' })
                if (seedRes.error && !isMissingRelationError(seedRes.error)) {
                    console.warn('Failed to seed missing staff profiles:', seedRes.error.message)
                } else {
                    seedRows.forEach((row) => {
                        profileByUserId.set(String(row.user_id), row as unknown as Record<string, unknown>)
                    })
                }
            }
        }

        const inviteByAuthUserId = new Map<string, Record<string, unknown>>()
        invitesRes.rows.forEach((row) => {
            const authUserId = String(row.auth_user_id ?? '')
            if (!authUserId) return
            if (!inviteByAuthUserId.has(authUserId)) {
                inviteByAuthUserId.set(authUserId, row)
            }
        })

        const rows = users.map((row) => {
            const userId = String(row.id ?? '')
            const profile = profileByUserId.get(userId)
            const linkedInvite = inviteByAuthUserId.get(userId)
            const inviteStatus = String(linkedInvite?.status ?? '').toLowerCase()
            const pendingInvite = inviteStatus === 'pending'
            const fallbackBranchId = row.branch_id ? String(row.branch_id) : null
            const branchId = linkedInvite?.branch_id ? String(linkedInvite.branch_id) : fallbackBranchId

            return {
                id: userId,
                name:
                    String(profile?.full_name ?? '') ||
                    String(linkedInvite?.full_name ?? '') ||
                    `Staff ${String(userId).slice(0, 6)}`,
                role: pendingInvite
                    ? normalizeRoleLabel(String(linkedInvite?.invited_role ?? row.role ?? 'cashier'))
                    : normalizeRoleLabel(String(row.role ?? 'cashier')),
                branch: branchId ? branchNameById.get(branchId) ?? 'Unassigned' : 'Unassigned',
                branch_id: branchId,
                email:
                    String(profile?.email ?? '') ||
                    String(linkedInvite?.email ?? '') ||
                    `${String(userId).slice(0, 8)}@inotech.ai`,
                phone: String(profile?.phone ?? '') || String(linkedInvite?.phone ?? '+91 00000 00000'),
                status: pendingInvite ? 'Invited' : normalizeStatusLabel(profile?.status),
                shift: pendingInvite ? 'Invite Pending' : String(profile?.shift_label ?? '09:00 AM - 06:00 PM'),
                today_sales: Number(profile?.today_sales ?? 0),
                tickets: Number(profile?.tickets ?? 0),
                source: pendingInvite ? 'invite' : 'user',
                created_at: String(row.created_at ?? profile?.created_at ?? new Date().toISOString()),
                last_active: pendingInvite
                    ? String(linkedInvite?.sent_at ?? 'Invitation sent')
                    : formatLastActive(profile?.last_active_at),
            }
        })

        if (invitesRes.available) {
            invitesRes.rows.forEach((row) => {
                const status = String(row.status ?? 'pending').toLowerCase()
                if (status !== 'pending') return

                const authUserId = String(row.auth_user_id ?? '')
                if (authUserId && userIdSet.has(authUserId)) return

                rows.push({
                    id: `invite-${String(row.id ?? '')}`,
                    name: String(row.full_name ?? 'Invited Staff'),
                    role: normalizeRoleLabel(String(row.invited_role ?? 'cashier')),
                    branch: row.branch_id ? branchNameById.get(String(row.branch_id)) ?? 'Unassigned' : 'Unassigned',
                    branch_id: row.branch_id ? String(row.branch_id) : null,
                    email: String(row.email ?? ''),
                    phone: String(row.phone ?? '+91 00000 00000'),
                    status: 'Invited',
                    shift: 'Invite Pending',
                    today_sales: 0,
                    tickets: 0,
                    source: 'invite',
                    created_at: String(row.created_at ?? new Date().toISOString()),
                    last_active: String(row.sent_at ?? 'Invitation sent'),
                })
            })
        }

        return { success: true, data: rows }
    } catch (error: unknown) {
        console.error('getStaffDirectory error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch staff directory') }
    }
}

export async function updateStaffMember(staffId: string, patch: UpdateStaffInput): Promise<ActionResponse> {
    try {
        const session = await requireRole(['owner', 'manager'])
        const supabase = await createClient()

        const { data: user, error: userError } = await supabase
            .from('users')
            .select('id')
            .eq('id', staffId)
            .eq('tenant_id', session.tenantId)
            .maybeSingle()

        if (userError) throw userError
        if (!user?.id) return { success: false, error: 'Staff user not found in current tenant.' }

        const userPatch: Record<string, unknown> = {}
        if (patch.role) userPatch.role = patch.role
        if (typeof patch.branch_id !== 'undefined') userPatch.branch_id = patch.branch_id

        if (Object.keys(userPatch).length > 0) {
            const { error: updateError } = await supabase
                .from('users')
                .update(userPatch)
                .eq('id', staffId)
                .eq('tenant_id', session.tenantId)
            if (updateError) throw updateError
        }

        const profilePatch: Record<string, unknown> = {
            tenant_id: session.tenantId,
            user_id: staffId,
            updated_at: new Date().toISOString(),
        }
        let shouldUpsertProfile = false
        if (patch.status) {
            profilePatch.status = normalizeStatusForDb(patch.status)
            if (patch.status === 'Active') {
                profilePatch.last_active_at = new Date().toISOString()
            }
            shouldUpsertProfile = true
        }
        if (typeof patch.shift_label === 'string') {
            profilePatch.shift_label = patch.shift_label
            shouldUpsertProfile = true
        }
        if (typeof patch.full_name === 'string') {
            profilePatch.full_name = patch.full_name
            shouldUpsertProfile = true
        }
        if (typeof patch.phone === 'string') {
            profilePatch.phone = patch.phone
            shouldUpsertProfile = true
        }
        if (typeof patch.email === 'string') {
            profilePatch.email = patch.email
            shouldUpsertProfile = true
        }

        if (shouldUpsertProfile) {
            const { error: profileError } = await supabase
                .from(STAFF_PROFILES_TABLE)
                .upsert(profilePatch, { onConflict: 'user_id' })

            if (profileError) {
                if (isMissingRelationError(profileError)) {
                    return { success: false, error: 'Staff profile table missing. Run supabase/staff-rbac.sql and retry.' }
                }
                throw profileError
            }
        }

        revalidatePath('/staff')
        return { success: true }
    } catch (error: unknown) {
        console.error('updateStaffMember error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to update staff member') }
    }
}

export async function setStaffStatus(
    staffId: string,
    status: Exclude<StaffStatusLabel, 'Invited'>
): Promise<ActionResponse> {
    if (isInviteRecordId(staffId)) {
        return { success: false, error: 'Invited staff status cannot be updated until invite is accepted.' }
    }
    return updateStaffMember(staffId, { status })
}

export async function assignStaffShift(staffId: string, shiftLabel: string): Promise<ActionResponse> {
    if (isInviteRecordId(staffId)) {
        return { success: false, error: 'Assign shift is available only for active staff users.' }
    }

    const label = shiftLabel.trim()
    if (!label) return { success: false, error: 'Shift label is required.' }
    return updateStaffMember(staffId, { shift_label: label })
}

export async function markStaffAttendance(staffId: string): Promise<ActionResponse> {
    if (isInviteRecordId(staffId)) {
        return { success: false, error: 'Attendance can be marked only after invite acceptance.' }
    }
    return updateStaffMember(staffId, { status: 'Active' })
}

export async function transferStaffBranch(staffId: string, branchId: string | null): Promise<ActionResponse> {
    try {
        const session = await requireRole(['owner', 'manager'])
        const supabase = await createClient()

        if (isInviteRecordId(staffId)) {
            return { success: false, error: 'Invited staff branch cannot be changed until invite is accepted.' }
        }

        if (branchId) {
            const { data: branch, error: branchError } = await supabase
                .from('branches')
                .select('id')
                .eq('tenant_id', session.tenantId)
                .eq('id', branchId)
                .maybeSingle()

            if (branchError) throw branchError
            if (!branch?.id) return { success: false, error: 'Target branch not found for current tenant.' }
        }

        return updateStaffMember(staffId, { branch_id: branchId })
    } catch (error: unknown) {
        console.error('transferStaffBranch error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to transfer staff branch') }
    }
}

export async function getStaffPermissions(): Promise<ActionResponse<{ permissions: PermissionMatrix; backendReady: boolean }>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const defaults = clonePermissionMatrix(DEFAULT_PERMISSION_MATRIX)
        const { data, error } = await supabase
            .from(STAFF_RBAC_TABLE)
            .select('role,module_name,can_view,can_create,can_edit,can_approve,can_export')
            .eq('tenant_id', session.tenantId)

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: true, data: { permissions: defaults, backendReady: false } }
            }
            throw error
        }

        const rows = (data ?? []) as Array<Record<string, unknown>>
        if (rows.length === 0) {
            const seedRows = buildPermissionRowsForInsert(session.tenantId, session.id, defaults)
            const { error: seedError } = await supabase.from(STAFF_RBAC_TABLE).insert(seedRows)
            if (seedError && !isMissingRelationError(seedError)) throw seedError

            return {
                success: true,
                data: {
                    permissions: defaults,
                    backendReady: !isMissingRelationError(seedError),
                },
            }
        }

        const merged = mergePermissionRows(defaults, rows)
        return { success: true, data: { permissions: merged, backendReady: true } }
    } catch (error: unknown) {
        console.error('getStaffPermissions error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to load staff permissions') }
    }
}

export async function setStaffPermission(
    role: StaffRoleLabel,
    moduleName: string,
    key: PermissionKey,
    value: boolean
): Promise<ActionResponse> {
    try {
        const session = await requireRole(['owner', 'manager'])
        const supabase = await createClient()

        const roleDb = normalizeRoleForDb(role)
        const { data: existing, error: existingError } = await supabase
            .from(STAFF_RBAC_TABLE)
            .select('can_view,can_create,can_edit,can_approve,can_export')
            .eq('tenant_id', session.tenantId)
            .eq('role', roleDb)
            .eq('module_name', moduleName)
            .maybeSingle()

        if (existingError) {
            if (isMissingRelationError(existingError)) {
                return { success: false, error: 'Staff RBAC table missing. Run supabase/staff-rbac.sql and retry.' }
            }
            throw existingError
        }

        const baseline = existing
            ? {
                  view: Boolean(existing.can_view),
                  create: Boolean(existing.can_create),
                  edit: Boolean(existing.can_edit),
                  approve: Boolean(existing.can_approve),
                  export: Boolean(existing.can_export),
              }
            : getDefaultPermissionRow(role, moduleName)

        baseline[key] = value

        const { error: upsertError } = await supabase
            .from(STAFF_RBAC_TABLE)
            .upsert(
                {
                    tenant_id: session.tenantId,
                    role: roleDb,
                    module_name: moduleName,
                    can_view: baseline.view,
                    can_create: baseline.create,
                    can_edit: baseline.edit,
                    can_approve: baseline.approve,
                    can_export: baseline.export,
                    updated_by: session.id,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'tenant_id,role,module_name' }
            )

        if (upsertError) {
            if (isMissingRelationError(upsertError)) {
                return { success: false, error: 'Staff RBAC table missing. Run supabase/staff-rbac.sql and retry.' }
            }
            throw upsertError
        }

        revalidatePath('/staff')
        return { success: true }
    } catch (error: unknown) {
        console.error('setStaffPermission error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to update staff permission') }
    }
}

export async function createStaffProfile(input: CreateStaffProfileInput): Promise<ActionResponse> {
    try {
        const session = await requireRole(['owner', 'manager'])
        const supabase = await createClient()

        const fullName = input.name.trim()
        if (!fullName) {
            return { success: false, error: 'Staff name is required.' }
        }

        const email = input.email?.trim().toLowerCase() ?? ''
        if (!email) {
            return { success: false, error: 'Staff email is required for invite flow.' }
        }

        // Enforce staff seat limits by tenant plan. Also counts pending invites if invitation table exists.
        const { data: tenant, error: tenantError } = await supabase
            .from('tenants')
            .select('plan')
            .eq('id', session.tenantId)
            .single()
        if (tenantError) throw tenantError

        const plan = String(tenant.plan ?? 'starter').toLowerCase()
        const seatLimit =
            PLAN_STAFF_LIMITS[plan as keyof typeof PLAN_STAFF_LIMITS] ??
            PLAN_STAFF_LIMITS.starter

        const staffCountRes = await supabase
            .from('users')
            .select('id', { count: 'exact', head: true })
            .eq('tenant_id', session.tenantId)
        if (staffCountRes.error) throw staffCountRes.error

        let pendingInvitesCount = 0
        const invitesCountRes = await supabase
            .from(STAFF_INVITATIONS_TABLE)
            .select('id', { count: 'exact', head: true })
            .eq('tenant_id', session.tenantId)
            .eq('status', 'pending')

        if (!invitesCountRes.error) {
            pendingInvitesCount = Number(invitesCountRes.count ?? 0)
        } else if (!isMissingRelationError(invitesCountRes.error)) {
            throw invitesCountRes.error
        }

        const totalSeatsInUse = Number(staffCountRes.count ?? 0) + pendingInvitesCount
        if (totalSeatsInUse >= seatLimit) {
            return {
                success: false,
                error: `Staff seat limit reached for your ${plan} plan (${seatLimit} maximum). Please upgrade your plan to add more staff.`,
            }
        }

        const role = normalizeRoleForDb(input.role)
        const branchName = input.branch?.trim() ?? ''
        let branchId: string | null = input.branchId ? String(input.branchId) : null

        if (branchId) {
            const { data: branch, error: branchError } = await supabase
                .from('branches')
                .select('id')
                .eq('tenant_id', session.tenantId)
                .eq('id', branchId)
                .maybeSingle()
            if (branchError) throw branchError
            if (!branch?.id) {
                return { success: false, error: 'Selected branch not found for current tenant.' }
            }
        } else if (branchName) {
            const { data: branch, error: branchError } = await supabase
                .from('branches')
                .select('id')
                .eq('tenant_id', session.tenantId)
                .eq('name', branchName)
                .maybeSingle()
            if (branchError) throw branchError
            branchId = branch?.id ? String(branch.id) : null
        }

        const inviteToken = buildInviteToken()
        const { data, error } = await supabase
            .from(STAFF_INVITATIONS_TABLE)
            .insert({
                tenant_id: session.tenantId,
                full_name: fullName,
                email,
                phone: input.phone?.trim() || null,
                invited_role: role,
                branch_id: branchId,
                status: 'pending',
                invite_token: inviteToken,
                invited_by: session.id,
                sent_at: new Date().toISOString(),
            })
            .select('id,full_name,email,phone,invited_role,branch_id,status,sent_at,created_at,auth_user_id')
            .single()

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: false, error: 'Staff invitation table missing. Run supabase/staff-invitations.sql and retry.' }
            }
            if ((error as { code?: string } | null)?.code === '23505') {
                return { success: false, error: 'An active invite already exists for this email.' }
            }
            throw error
        }

        let authUserId: string | null = null
        let authInviteSent = false
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
        const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim()

        if (serviceRoleKey) {
            try {
                const adminClient = createSupabaseClient(getSupabaseUrl(), serviceRoleKey, {
                    auth: { autoRefreshToken: false, persistSession: false },
                })
                const redirectTo = appUrl ? `${appUrl.replace(/\/$/, '')}/login` : undefined

                const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
                    email,
                    {
                        data: {
                            full_name: fullName,
                            tenant_id: session.tenantId,
                            role,
                        },
                        ...(redirectTo ? { redirectTo } : {}),
                    }
                )

                if (!inviteError) {
                    authInviteSent = true
                    authUserId = inviteData.user?.id ? String(inviteData.user.id) : null
                } else {
                    console.warn('Supabase auth invite failed; proceeding in invitation-ledger mode:', inviteError.message)
                }
            } catch (authError) {
                console.warn('Supabase auth invite skipped due to runtime error:', authError)
            }
        }

        if (authUserId) {
            const dbRole = normalizeRoleForUsersTable(role)
            const upsertUser = await supabase.from('users').upsert(
                {
                    id: authUserId,
                    tenant_id: session.tenantId,
                    role: dbRole,
                    branch_id: branchId,
                },
                { onConflict: 'id' }
            )
            if (upsertUser.error) {
                console.warn('Failed to pre-provision invited auth user in users table:', upsertUser.error.message)
            } else {
                await supabase
                    .from(STAFF_INVITATIONS_TABLE)
                    .update({ auth_user_id: authUserId, updated_at: new Date().toISOString() })
                    .eq('id', data.id)

                const profileSeed = await supabase
                    .from(STAFF_PROFILES_TABLE)
                    .upsert(
                        {
                            tenant_id: session.tenantId,
                            user_id: authUserId,
                            full_name: fullName,
                            email,
                            phone: input.phone?.trim() || null,
                            status: 'active',
                            shift_label: '09:00 AM - 06:00 PM',
                            updated_at: new Date().toISOString(),
                        },
                        { onConflict: 'user_id' }
                    )
                if (profileSeed.error && !isMissingRelationError(profileSeed.error)) {
                    console.warn('Failed to seed staff profile:', profileSeed.error.message)
                }
            }
        }

        revalidatePath('/staff')
        return { success: true, data: { ...data, authUserId, authInviteSent } }
    } catch (error: unknown) {
        console.error('createStaffProfile error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to create staff invite') }
    }
}

function clonePermissionMatrix(source: PermissionMatrix): PermissionMatrix {
    return {
        Owner: source.Owner.map((row) => ({ ...row })),
        Manager: source.Manager.map((row) => ({ ...row })),
        Cashier: source.Cashier.map((row) => ({ ...row })),
        Inventory: source.Inventory.map((row) => ({ ...row })),
    }
}

function mergePermissionRows(
    defaults: PermissionMatrix,
    rows: Array<Record<string, unknown>>
): PermissionMatrix {
    const matrix = clonePermissionMatrix(defaults)

    rows.forEach((row) => {
        const roleLabel = normalizeRoleLabel(String(row.role ?? 'cashier'))
        const moduleName = String(row.module_name ?? '')
        if (!moduleName) return

        const index = matrix[roleLabel].findIndex((entry) => entry.module === moduleName)
        const updated: PermissionRow = {
            module: moduleName,
            view: Boolean(row.can_view),
            create: Boolean(row.can_create),
            edit: Boolean(row.can_edit),
            approve: Boolean(row.can_approve),
            export: Boolean(row.can_export),
        }

        if (index >= 0) {
            matrix[roleLabel][index] = updated
        } else {
            matrix[roleLabel].push(updated)
        }
    })

    return matrix
}

function buildPermissionRowsForInsert(
    tenantId: string,
    userId: string,
    matrix: PermissionMatrix
): Array<Record<string, unknown>> {
    return (Object.entries(matrix) as Array<[StaffRoleLabel, PermissionRow[]]>).flatMap(([roleLabel, rows]) =>
        rows.map((row) => ({
            tenant_id: tenantId,
            role: normalizeRoleForDb(roleLabel),
            module_name: row.module,
            can_view: row.view,
            can_create: row.create,
            can_edit: row.edit,
            can_approve: row.approve,
            can_export: row.export,
            updated_by: userId,
            updated_at: new Date().toISOString(),
        }))
    )
}

function getDefaultPermissionRow(role: StaffRoleLabel, moduleName: string): PermissionRow {
    const existing = DEFAULT_PERMISSION_MATRIX[role].find((row) => row.module === moduleName)
    if (existing) return { ...existing }
    return { module: moduleName, view: false, create: false, edit: false, approve: false, export: false }
}

function normalizeRoleForDb(role: CreateStaffProfileInput['role'] | StaffRoleLabel): StaffRoleDb {
    const value = role.toLowerCase()
    if (value === 'owner') return 'owner'
    if (value === 'manager') return 'manager'
    if (value === 'inventory') return 'inventory'
    return 'cashier'
}

function normalizeRoleForUsersTable(role: StaffRoleDb): StaffRoleDb {
    if (role === 'owner') return 'owner'
    if (role === 'manager') return 'manager'
    if (role === 'inventory') return 'inventory'
    return 'cashier'
}

function normalizeRoleLabel(role: string): StaffRoleLabel {
    const value = role.toLowerCase()
    if (value === 'owner') return 'Owner'
    if (value === 'manager') return 'Manager'
    if (value === 'inventory') return 'Inventory'
    return 'Cashier'
}

function normalizeStatusForDb(status: Exclude<StaffStatusLabel, 'Invited'>): StaffStatusDb {
    if (status === 'On Leave') return 'on_leave'
    if (status === 'Inactive') return 'inactive'
    return 'active'
}

function normalizeStatusLabel(raw: unknown): Exclude<StaffStatusLabel, 'Invited'> {
    const value = String(raw ?? '').toLowerCase()
    if (value === 'on_leave') return 'On Leave'
    if (value === 'inactive') return 'Inactive'
    return 'Active'
}

function formatLastActive(raw: unknown): string {
    if (!raw) return 'Online'
    return String(raw)
}

function buildInviteToken(): string {
    return `invite_${randomUUID().replace(/-/g, '')}`
}

function isInviteRecordId(value: string): boolean {
    return value.startsWith('invite-')
}

function isMissingRelationError(error: unknown): boolean {
    return (error as { code?: string } | null)?.code === '42P01'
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
    const message = (error as { message?: unknown } | null)?.message
    if (typeof message === 'string' && message.trim().length > 0) return message
    const details = (error as { details?: unknown } | null)?.details
    if (typeof details === 'string' && details.trim().length > 0) return details
    return fallback
}
