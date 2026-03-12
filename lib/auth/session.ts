import { createClient } from '@/lib/supabase/server'

export interface UserSession {
    id: string
    email: string | undefined
    tenantId: string
    role: UserRole
    branchId: string | null
}

export type UserRole = 'owner' | 'manager' | 'cashier' | 'inventory'

/**
 * Get the current authenticated user with tenant information
 * Returns null if user is not authenticated
 */
export async function getSession(): Promise<UserSession | null> {
    try {
        const supabase = await createClient()

        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser()

        if (authError || !user) {
            return null
        }

        // Fetch user details with tenant info
        const { data: userData, error: userError } = await supabase
            .from('users')
            .select('tenant_id, role, branch_id')
            .eq('id', user.id)
            .single()

        if (userError || !userData) {
            return null
        }

        return {
            id: user.id,
            email: user.email,
            tenantId: userData.tenant_id,
            role: userData.role,
            branchId: userData.branch_id,
        }
    } catch (error) {
        console.error('Get session error:', error)
        return null
    }
}

/**
 * Require authentication - throws error if not authenticated
 * Use this in server components/actions that require auth
 */
export async function requireAuth(): Promise<UserSession> {
    const session = await getSession()

    if (!session) {
        throw new Error('Unauthorized')
    }

    return session
}

/**
 * Require specific role - throws error if user doesn't have required role
 */
export async function requireRole(
    allowedRoles: UserRole[]
): Promise<UserSession> {
    const session = await requireAuth()

    if (!allowedRoles.includes(session.role)) {
        throw new Error('Forbidden: Insufficient permissions')
    }

    return session
}
