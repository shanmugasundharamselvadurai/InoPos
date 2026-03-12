'use server'

import { revalidatePath } from 'next/cache'

import { requireAuth } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type MovementType = 'SALE' | 'PURCHASE' | 'ADJUSTMENT' | 'DAMAGE' | 'TRANSFER_OUT' | 'TRANSFER_IN'

type InventoryMovement = {
    id: string
    product_id: string
    movement_type: MovementType
    quantity: number
    before_stock: number | null
    after_stock: number | null
    source_branch: string | null
    destination_branch: string | null
    reason: string | null
    reference_id: string | null
    created_at: string
}

type MovementSnapshot = {
    backendReady: boolean
    movements: InventoryMovement[]
}

type RecordTransferInput = {
    productId: string
    qty: number
    from: string
    to: string
}

type RecordWastageInput = {
    productId: string
    qty: number
    reason: string
}

const INVENTORY_MOVEMENTS_TABLE = 'inventory_movements'

export async function getInventoryMovements(limit = 100): Promise<ActionResponse<MovementSnapshot>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data, error } = await supabase
            .from(INVENTORY_MOVEMENTS_TABLE)
            .select('*')
            .eq('tenant_id', session.tenantId)
            .order('created_at', { ascending: false })
            .limit(limit)

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: true, data: { backendReady: false, movements: [] } }
            }
            throw error
        }

        return {
            success: true,
            data: {
                backendReady: true,
                movements: (data ?? []) as InventoryMovement[],
            },
        }
    } catch (error: unknown) {
        console.error('getInventoryMovements error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch inventory movement ledger') }
    }
}

export async function recordInventoryTransfer(input: RecordTransferInput): Promise<ActionResponse<{ afterStock: number }>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()
        if (input.qty <= 0) return { success: false, error: 'Transfer quantity must be greater than zero.' }

        const { data: product, error: productError } = await supabase
            .from('products')
            .select('id,stock,branch_id')
            .eq('tenant_id', session.tenantId)
            .eq('id', input.productId)
            .single()

        if (productError) throw productError

        const beforeStock = Number((product as Record<string, unknown>).stock ?? 0)
        const afterStock = Math.max(0, beforeStock - input.qty)

        const { error: updateError } = await supabase
            .from('products')
            .update({ stock: afterStock })
            .eq('tenant_id', session.tenantId)
            .eq('id', input.productId)

        if (updateError) throw updateError

        const { error: movementError } = await supabase.from(INVENTORY_MOVEMENTS_TABLE).insert({
            tenant_id: session.tenantId,
            product_id: input.productId,
            movement_type: 'TRANSFER_OUT',
            quantity: -Math.abs(input.qty),
            before_stock: beforeStock,
            after_stock: afterStock,
            branch_id: product.branch_id,
            source_branch: input.from,
            destination_branch: input.to,
            reason: 'Branch transfer',
            reference_id: `TR-${Date.now()}`,
            created_by: session.id,
        })

        if (movementError) {
            if (isMissingRelationError(movementError)) {
                return { success: false, error: 'Inventory movement table is not deployed yet. Run operations-ledgers SQL first.' }
            }
            throw movementError
        }

        revalidatePath('/inventory')
        return { success: true, data: { afterStock } }
    } catch (error: unknown) {
        console.error('recordInventoryTransfer error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to record stock transfer') }
    }
}

export async function recordInventoryWastage(input: RecordWastageInput): Promise<ActionResponse<{ afterStock: number }>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()
        if (input.qty <= 0) return { success: false, error: 'Wastage quantity must be greater than zero.' }

        const { data: product, error: productError } = await supabase
            .from('products')
            .select('id,stock,branch_id')
            .eq('tenant_id', session.tenantId)
            .eq('id', input.productId)
            .single()

        if (productError) throw productError

        const beforeStock = Number((product as Record<string, unknown>).stock ?? 0)
        const afterStock = Math.max(0, beforeStock - input.qty)

        const { error: updateError } = await supabase
            .from('products')
            .update({ stock: afterStock })
            .eq('tenant_id', session.tenantId)
            .eq('id', input.productId)

        if (updateError) throw updateError

        const { error: movementError } = await supabase.from(INVENTORY_MOVEMENTS_TABLE).insert({
            tenant_id: session.tenantId,
            product_id: input.productId,
            movement_type: 'DAMAGE',
            quantity: -Math.abs(input.qty),
            before_stock: beforeStock,
            after_stock: afterStock,
            branch_id: product.branch_id,
            source_branch: null,
            destination_branch: null,
            reason: input.reason,
            reference_id: `DMG-${Date.now()}`,
            created_by: session.id,
        })

        if (movementError) {
            if (isMissingRelationError(movementError)) {
                return { success: false, error: 'Inventory movement table is not deployed yet. Run operations-ledgers SQL first.' }
            }
            throw movementError
        }

        revalidatePath('/inventory')
        return { success: true, data: { afterStock } }
    } catch (error: unknown) {
        console.error('recordInventoryWastage error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to record wastage/damage') }
    }
}

export async function recordSaleInventoryMovements(saleId: string): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data: saleItems, error: saleItemsError } = await supabase
            .from('sale_items')
            .select('product_id,quantity')
            .eq('sale_id', saleId)

        if (saleItemsError) {
            if (isMissingRelationError(saleItemsError)) return { success: true }
            throw saleItemsError
        }

        for (const row of (saleItems ?? []) as Array<Record<string, unknown>>) {
            const productId = String(row.product_id ?? '')
            if (!productId) continue
            const qty = Math.abs(Number(row.quantity ?? 0))

            const { data: product } = await supabase
                .from('products')
                .select('stock,branch_id')
                .eq('tenant_id', session.tenantId)
                .eq('id', productId)
                .maybeSingle()

            const afterStock = Number((product as Record<string, unknown> | null)?.stock ?? 0)
            const beforeStock = afterStock + qty

            const { error: insertError } = await supabase.from(INVENTORY_MOVEMENTS_TABLE).insert({
                tenant_id: session.tenantId,
                product_id: productId,
                movement_type: 'SALE',
                quantity: -qty,
                before_stock: beforeStock,
                after_stock: afterStock,
                branch_id: (product as Record<string, unknown> | null)?.branch_id ?? null,
                source_branch: null,
                destination_branch: null,
                reason: 'POS sale',
                reference_id: saleId,
                created_by: session.id,
            })

            if (insertError && !isMissingRelationError(insertError)) {
                throw insertError
            }
        }

        return { success: true }
    } catch (error: unknown) {
        console.error('recordSaleInventoryMovements error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to record sale inventory movement') }
    }
}

function isMissingRelationError(error: unknown): boolean {
    const maybeCode = (error as { code?: string } | null)?.code
    const maybeMessage = String((error as { message?: string } | null)?.message ?? '')
    return (
        maybeCode === '42P01' ||
        maybeCode === 'PGRST205' ||
        maybeMessage.includes('Could not find the table') ||
        maybeMessage.includes('does not exist')
    )
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    const maybeMessage = (error as { message?: string } | null)?.message
    if (typeof maybeMessage === 'string' && maybeMessage.trim().length > 0) return maybeMessage
    return fallback
}
