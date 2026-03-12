'use server'

import { createClient } from '@/lib/supabase/server'
import { requireAuth, requireRole } from '@/lib/auth/session'
import { revalidatePath } from 'next/cache'
import { ActionResponse } from './branch'

/**
 * Open a new shift for the current cashier/manager
 */
export async function openShift(branch_id: string, opening_cash: number): Promise<ActionResponse> {
    try {
        const session = await requireRole(['cashier', 'manager'])
        const supabase = await createClient()

        // 1. Validate no active shift exists for this user
        const { data: activeShift, error: checkError } = await supabase
            .from('shifts')
            .select('id')
            .eq('tenant_id', session.tenantId)
            .eq('cashier_id', session.id)
            .eq('status', 'open')
            .maybeSingle()

        if (checkError) throw checkError
        if (activeShift) {
            return { success: false, error: 'You already have an active shift open.' }
        }

        // 2. Open new shift
        const { data: shift, error: openError } = await supabase
            .from('shifts')
            .insert({
                tenant_id: session.tenantId,
                branch_id: branch_id,
                cashier_id: session.id,
                opening_cash: opening_cash,
                status: 'open',
                opened_at: new Date().toISOString(),
            })
            .select()
            .single()

        if (openError) throw openError

        revalidatePath('/shift-management')
        revalidatePath('/pos')
        return { success: true, data: shift }
    } catch (error: unknown) {
        console.error('openShift error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to open shift') }
    }
}

/**
 * Get the current active shift for the logged-in user
 */
export async function getActiveShift(): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data, error } = await supabase
            .from('shifts')
            .select('*')
            .eq('tenant_id', session.tenantId)
            .eq('cashier_id', session.id)
            .eq('status', 'open')
            .maybeSingle()

        if (error) throw error

        return { success: true, data }
    } catch (error: unknown) {
        console.error('getActiveShift error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch active shift') }
    }
}

/**
 * Fetch all shifts for current tenant
 */
export async function getShifts(limit = 30): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data, error } = await supabase
            .from('shifts')
            .select('*')
            .eq('tenant_id', session.tenantId)
            .order('opened_at', { ascending: false })
            .limit(limit)

        if (error) throw error

        return { success: true, data: data ?? [] }
    } catch (error: unknown) {
        console.error('getShifts error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch shifts') }
    }
}

/**
 * Open shift using current user's assigned branch
 */
export async function openShiftForCurrentUser(opening_cash: number): Promise<ActionResponse> {
    try {
        const session = await requireRole(['cashier', 'manager'])
        if (!session.branchId) {
            return { success: false, error: 'No branch assigned for this user. Please assign branch first.' }
        }
        return await openShift(session.branchId, opening_cash)
    } catch (error: unknown) {
        console.error('openShiftForCurrentUser error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to open shift') }
    }
}

/**
 * Close the current shift and reconcile totals
 */
export async function closeShift(shift_id: string, closing_cash: number): Promise<ActionResponse> {
    try {
        const session = await requireRole(['cashier', 'manager'])
        const supabase = await createClient()

        // 1. Fetch shift details for this tenant and validate ownership scope.
        const { data: shift, error: shiftError } = await supabase
            .from('shifts')
            .select('*')
            .eq('tenant_id', session.tenantId)
            .eq('id', shift_id)
            .single()

        if (shiftError) throw shiftError
        if (!shift) {
            return { success: false, error: 'Shift not found for current tenant.' }
        }
        if (session.role === 'cashier' && String(shift.cashier_id ?? '') !== session.id) {
            return { success: false, error: 'Forbidden: You can close only your own shift.' }
        }
        if (shift.status === 'closed') {
            return { success: false, error: 'Shift is already closed.' }
        }

        // 2. Calculate total sales for this exact shift window scope.
        const { data: sales, error: salesError } = await supabase
            .from('sales')
            .select('total')
            .eq('tenant_id', session.tenantId)
            .eq('cashier_id', shift.cashier_id)
            .eq('branch_id', shift.branch_id)
            .gte('created_at', shift.opened_at)

        if (salesError) throw salesError

        const totalSales = sales.reduce((sum, sale) => sum + Number(sale.total), 0)
        const expectedCash = Number(shift.opening_cash) + totalSales

        // 3. Update shift status to closed
        const { data: updatedShift, error: closeError } = await supabase
            .from('shifts')
            .update({
                closing_cash: closing_cash,
                status: 'closed',
                closed_at: new Date().toISOString(),
            })
            .eq('tenant_id', session.tenantId)
            .eq('id', shift_id)
            .select()
            .single()

        if (closeError) throw closeError

        revalidatePath('/shift-management')
        revalidatePath('/pos')
        return {
            success: true,
            data: {
                ...updatedShift,
                expected_cash: expectedCash,
                actual_cash: closing_cash,
                difference: closing_cash - expectedCash,
                total_sales: totalSales
            }
        }
    } catch (error: unknown) {
        console.error('closeShift error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to close shift') }
    }
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}
