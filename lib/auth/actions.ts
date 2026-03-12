'use server'

import { createClient as createAdminClient } from '@supabase/supabase-js'

import { getSupabaseUrl } from '@/lib/supabase/env'
import { createClient } from '@/lib/supabase/server'

export interface SignupData {
    email: string
    password: string
    tenantName: string
    fullName?: string
}

export interface LoginData {
    email: string
    password: string
}

export interface AuthResponse {
    success: boolean
    error?: string
    note?: string
    data?: {
        userId: string
        tenantId: string
        email: string
    }
}

type ProvisionResult = {
    success: boolean
    tenantId?: string
    error?: string
}

type UserRole = 'owner' | 'manager' | 'cashier'

export async function signup(data: SignupData): Promise<AuthResponse> {
    try {
        const supabase = await createClient()

        const { data: authData, error: authError } = await supabase.auth.signUp({
            email: data.email,
            password: data.password,
            options: {
                data: {
                    full_name: data.fullName ?? null,
                    tenant_name: data.tenantName,
                },
            },
        })

        if (authError || !authData.user) {
            return { success: false, error: authError?.message || 'Failed to create user' }
        }

        let tenantId = ''
        let note = ''

        if (authData.session) {
            const provision = await ensureTenantProvisioning(data.tenantName)
            if (provision.success && provision.tenantId) {
                tenantId = provision.tenantId
            } else if (provision.error) {
                note = `${provision.error} You can continue and login again to complete setup.`
            }
        } else {
            note = 'Check your email for verification. Tenant setup will complete on first login.'
        }

        return {
            success: true,
            note,
            data: {
                userId: authData.user.id,
                tenantId,
                email: data.email,
            },
        }
    } catch (error) {
        console.error('Signup error:', error)
        return { success: false, error: 'An unexpected error occurred during signup' }
    }
}

export async function login(data: LoginData): Promise<AuthResponse> {
    try {
        const supabase = await createClient()

        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
            email: data.email,
            password: data.password,
        })

        if (authError || !authData.user) {
            return { success: false, error: authError?.message || 'Invalid credentials' }
        }

        const tenantHint = String(authData.user.user_metadata?.tenant_name ?? 'My Store')
        const provision = await ensureTenantProvisioning(tenantHint)
        if (!provision.success || !provision.tenantId) {
            return {
                success: false,
                error: provision.error ?? 'Unable to initialize tenant context. Run auth-bootstrap SQL and retry.',
            }
        }

        const tenantId = provision.tenantId
        const { error: metadataError } = await supabase.auth.updateUser({
            data: { tenant_id: tenantId },
        })
        if (metadataError) {
            console.error('Failed to update session metadata:', metadataError)
        }

        return {
            success: true,
            data: {
                userId: authData.user.id,
                tenantId,
                email: data.email,
            },
        }
    } catch (error) {
        console.error('Login error:', error)
        return { success: false, error: 'An unexpected error occurred during login' }
    }
}

export async function logout(): Promise<{ success: boolean; error?: string }> {
    try {
        const supabase = await createClient()
        const { error } = await supabase.auth.signOut()
        if (error) return { success: false, error: error.message }
        return { success: true }
    } catch (error) {
        console.error('Logout error:', error)
        return { success: false, error: 'An unexpected error occurred during logout' }
    }
}

export async function getCurrentUser() {
    try {
        const supabase = await createClient()
        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser()

        if (authError || !user) return null

        const { data: userData, error: userError } = await supabase
            .from('users')
            .select('tenant_id, role, branch_id')
            .eq('id', user.id)
            .single()

        if (userError || !userData) return null

        return {
            id: user.id,
            email: user.email,
            tenantId: userData.tenant_id,
            role: userData.role,
            branchId: userData.branch_id,
        }
    } catch (error) {
        console.error('Get current user error:', error)
        return null
    }
}

async function ensureTenantProvisioning(tenantName: string): Promise<ProvisionResult> {
    try {
        const supabase = await createClient()
        const {
            data: { user },
            error: userError,
        } = await supabase.auth.getUser()
        if (userError || !user) {
            return { success: false, error: 'Authenticated user not found.' }
        }

        const existing = await supabase
            .from('users')
            .select('tenant_id')
            .eq('id', user.id)
            .maybeSingle()

        if (!existing.error && existing.data?.tenant_id) {
            return { success: true, tenantId: String(existing.data.tenant_id) }
        }

        const invitationLink = await tryLinkInvitedUser(user.id, user.email, user.user_metadata)
        if (invitationLink.success && invitationLink.tenantId) {
            return invitationLink
        }
        if (invitationLink.error) {
            return invitationLink
        }

        const hasTenantNameMetadata =
            typeof user.user_metadata?.tenant_name === 'string' &&
            user.user_metadata.tenant_name.trim().length > 0
        if (!hasTenantNameMetadata) {
            return {
                success: false,
                error:
                    'Tenant mapping not found for this account. Ask owner to resend staff invitation (with auth invite enabled) and retry.',
            }
        }

        const rpcAttempt = await supabase.rpc('bootstrap_tenant_owner', {
            p_tenant_name: sanitizeTenantName(tenantName),
        })

        if (!rpcAttempt.error) {
            const payload = (rpcAttempt.data ?? {}) as Record<string, unknown>
            const tenantId = String(payload.tenant_id ?? payload.tenantId ?? '')
            if (tenantId) return { success: true, tenantId }
        } else if (!isMissingFunctionError(rpcAttempt.error)) {
            throw rpcAttempt.error
        }

        const directProvision = await provisionTenantDirectly(supabase, user.id, tenantName)
        if (directProvision.success && directProvision.tenantId) {
            return directProvision
        }

        return {
            success: false,
            error:
                directProvision.error ??
                'Provisioning function missing. Run supabase/auth-bootstrap.sql in SQL Editor.',
        }
    } catch (error: unknown) {
        console.error('ensureTenantProvisioning error:', error)
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Tenant provisioning failed',
        }
    }
}

async function provisionTenantDirectly(
    supabase: Awaited<ReturnType<typeof createClient>>,
    userId: string,
    tenantName: string
): Promise<ProvisionResult> {
    const tenantInsert = await supabase
        .from('tenants')
        .insert({
            name: sanitizeTenantName(tenantName),
            plan: 'starter',
        })
        .select('id')
        .single()

    if (tenantInsert.error || !tenantInsert.data?.id) {
        return {
            success: false,
            error:
                'Unable to create tenant with current permissions. Run supabase/auth-bootstrap.sql and retry login.',
        }
    }

    const tenantId = String(tenantInsert.data.id)
    const userUpsert = await supabase.from('users').upsert(
        {
            id: userId,
            tenant_id: tenantId,
            role: 'owner',
            branch_id: null,
        },
        { onConflict: 'id' }
    )

    if (userUpsert.error) {
        return { success: false, error: userUpsert.error.message }
    }

    return { success: true, tenantId }
}

function sanitizeTenantName(value: string): string {
    const text = value.trim()
    return text.length > 0 ? text : 'My Store'
}

function isMissingFunctionError(error: unknown): boolean {
    const code = (error as { code?: string } | null)?.code
    return code === '42883'
}

function normalizeRole(value: unknown): UserRole {
    const role = String(value ?? '').toLowerCase()
    if (role === 'owner') return 'owner'
    if (role === 'manager') return 'manager'
    return 'cashier'
}

function getServiceRoleKey(): string | null {
    const value = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    return value && value.length > 0 ? value : null
}

function isMissingRelationError(error: unknown): boolean {
    return (error as { code?: string } | null)?.code === '42P01'
}

async function tryLinkInvitedUser(
    userId: string,
    email: string | undefined,
    metadata: Record<string, unknown> | undefined
): Promise<ProvisionResult> {
    const tenantIdFromMetadata = String(metadata?.tenant_id ?? '').trim()
    const roleFromMetadata = normalizeRole(metadata?.role)
    const branchIdFromMetadata = String(metadata?.branch_id ?? '').trim() || null

    if (tenantIdFromMetadata) {
        return linkUserWithServiceRole({
            userId,
            tenantId: tenantIdFromMetadata,
            role: roleFromMetadata,
            branchId: branchIdFromMetadata,
            email,
        })
    }

    if (!email) {
        return { success: false }
    }

    const serviceRoleKey = getServiceRoleKey()
    if (!serviceRoleKey) {
        return { success: false }
    }

    try {
        const admin = createAdminClient(getSupabaseUrl(), serviceRoleKey, {
            auth: { autoRefreshToken: false, persistSession: false },
        })

        const { data: inviteRow, error: inviteError } = await admin
            .from('staff_invitations')
            .select('id,tenant_id,invited_role,branch_id')
            .eq('email', email.toLowerCase())
            .eq('status', 'pending')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        if (inviteError) {
            if (isMissingRelationError(inviteError)) {
                return { success: false }
            }
            throw inviteError
        }

        if (!inviteRow?.tenant_id) {
            return { success: false }
        }

        const result = await linkUserWithServiceRole({
            userId,
            tenantId: String(inviteRow.tenant_id),
            role: normalizeRole(inviteRow.invited_role),
            branchId: inviteRow.branch_id ? String(inviteRow.branch_id) : null,
            email,
            invitationId: String(inviteRow.id),
        })
        return result
    } catch (error) {
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to resolve invitation mapping',
        }
    }
}

async function linkUserWithServiceRole(input: {
    userId: string
    tenantId: string
    role: UserRole
    branchId: string | null
    email?: string
    invitationId?: string
}): Promise<ProvisionResult> {
    const serviceRoleKey = getServiceRoleKey()
    if (!serviceRoleKey) {
        return {
            success: false,
            error:
                'SUPABASE_SERVICE_ROLE_KEY is missing. Configure it to enable staff invitation acceptance login flow.',
        }
    }

    try {
        const admin = createAdminClient(getSupabaseUrl(), serviceRoleKey, {
            auth: { autoRefreshToken: false, persistSession: false },
        })

        const { error: userUpsertError } = await admin.from('users').upsert(
            {
                id: input.userId,
                tenant_id: input.tenantId,
                role: input.role,
                branch_id: input.branchId,
            },
            { onConflict: 'id' }
        )

        if (userUpsertError) {
            return {
                success: false,
                error: `Unable to link invited user to tenant: ${userUpsertError.message}`,
            }
        }

        const acceptedPayload = {
            status: 'accepted',
            auth_user_id: input.userId,
            accepted_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        }

        if (input.invitationId) {
            await admin.from('staff_invitations').update(acceptedPayload).eq('id', input.invitationId)
        } else if (input.email) {
            await admin
                .from('staff_invitations')
                .update(acceptedPayload)
                .eq('email', input.email.toLowerCase())
                .eq('tenant_id', input.tenantId)
                .eq('status', 'pending')
        }

        return { success: true, tenantId: input.tenantId }
    } catch (error) {
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to link invited user',
        }
    }
}
