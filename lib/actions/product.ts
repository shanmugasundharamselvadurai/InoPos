'use server'

import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/auth/session'
import { revalidatePath } from 'next/cache'
import { ActionResponse } from './branch'

/**
 * Fetch products for the current tenant, filtered by branch if specified.
 * Enforces branch isolation: if a user is assigned to a branch, they can only fetch products for that branch.
 */
export async function getProducts(branchId?: string): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        let query = supabase.from('products').select('*')

        // Enforce branch isolation for users (managers/cashiers) tied to a specific branch
        if (session.branchId) {
            query = query.eq('branch_id', session.branchId)
        } else if (branchId) {
            // Owners/Managers not tied to a branch can specify a branch
            query = query.eq('branch_id', branchId)
        }

        const { data, error } = await query.order('name', { ascending: true })

        if (error) throw error

        return { success: true, data }
    } catch (error: unknown) {
        console.error('getProducts error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch products') }
    }
}

/**
 * Add a new product
 */
export async function addProduct(data: {
    name: string
    sku?: string
    price: number
    cost_price?: number
    stock?: number
    tax_rate?: number
    branch_id?: string
    category?: string
}): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        // Enforce branch assigned to user if applicable
        const finalBranchId = session.branchId || data.branch_id

        const insertPayload = {
            ...data,
            branch_id: finalBranchId,
            tenant_id: session.tenantId,
        }

        let product: unknown = null
        let error: { code?: string; message?: string } | null = null

        const primaryInsert = await supabase
            .from('products')
            .insert(insertPayload)
            .select()
            .single()
        product = primaryInsert.data
        error = primaryInsert.error

        if (error && isMissingColumnError(error) && typeof data.category === 'string') {
            const fallbackInsert = await supabase
                .from('products')
                .insert({
                    ...insertPayload,
                    category: undefined,
                })
                .select()
                .single()
            product = fallbackInsert.data
            error = fallbackInsert.error
        }

        if (error) throw error

        revalidatePath('/inventory')
        return { success: true, data: product }
    } catch (error: unknown) {
        console.error('addProduct error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to add product') }
    }
}

/**
 * Update an existing product
 */
export async function updateProduct(
    id: string,
    data: Partial<{
        name: string
        sku: string
        price: number
        cost_price: number
        stock: number
        tax_rate: number
        branch_id: string
        category: string
    }>
): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        let product: unknown = null
        let error: { code?: string; message?: string } | null = null

        const primaryUpdate = await supabase
            .from('products')
            .update(data)
            .eq('id', id)
            .eq('tenant_id', session.tenantId)
            .select()
            .single()
        product = primaryUpdate.data
        error = primaryUpdate.error

        if (error && isMissingColumnError(error) && 'category' in data) {
            const fallbackPatch = { ...data } as Partial<typeof data> & { category?: string }
            delete fallbackPatch.category
            const fallbackUpdate = await supabase
                .from('products')
                .update(fallbackPatch)
                .eq('id', id)
                .eq('tenant_id', session.tenantId)
                .select()
                .single()
            product = fallbackUpdate.data
            error = fallbackUpdate.error
        }

        if (error) throw error

        revalidatePath('/inventory')
        return { success: true, data: product }
    } catch (error: unknown) {
        console.error('updateProduct error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to update product') }
    }
}

/**
 * Delete a product
 */
export async function deleteProduct(id: string): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { error } = await supabase
            .from('products')
            .delete()
            .eq('id', id)
            .eq('tenant_id', session.tenantId)

        if (error) throw error

        revalidatePath('/inventory')
        return { success: true }
    } catch (error: unknown) {
        console.error('deleteProduct error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to delete product') }
    }
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    const maybeMessage = (error as { message?: string } | null)?.message
    if (typeof maybeMessage === 'string' && maybeMessage.trim().length > 0) return maybeMessage
    return fallback
}

function isMissingColumnError(error: unknown): boolean {
    const maybeCode = (error as { code?: string } | null)?.code
    return maybeCode === '42703'
}
