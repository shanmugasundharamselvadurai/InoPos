'use server'

import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/auth/session'
import { revalidatePath } from 'next/cache'
import { recordSaleInventoryMovements } from './inventory'

export interface PaymentItem {
    mode: string
    amount: number
}

export interface SaleItemData {
    product_id: string
    quantity: number
    price: number
}

export interface CreateSaleData {
    branchId: string
    customerId?: string | null
    payments: PaymentItem[]
    items: SaleItemData[]
    shiftId: string
}

export async function createSale(data: CreateSaleData) {
    try {
        const session = await requireAuth()
        const supabase = await createClient()
        const validationError = validateSalePayload(data)
        if (validationError) {
            return { success: false, error: validationError }
        }

        const rpcResult = await runCreateSaleTransaction(supabase, data, session.id)
        const { data: result, error } = rpcResult

        if (error) {
            console.error('RPC Error:', error)
            throw new Error(getErrorMessage(error, 'Failed to process sale'))
        }

        const payload = (result ?? {}) as Record<string, unknown>
        const saleId = String(payload.sale_id ?? '')
        const subtotal = Number(payload.subtotal ?? data.items.reduce((sum, item) => sum + item.price * item.quantity, 0))
        const tax = Number(payload.tax ?? 0)
        const expectedTotal = Number(payload.total ?? subtotal + tax)
        const paidTotal = Number(data.payments.reduce((sum, item) => sum + Number(item.amount ?? 0), 0).toFixed(2))
        const variance = Number((paidTotal - expectedTotal).toFixed(2))
        const status = Math.abs(variance) <= 0.01 ? 'BALANCED' : 'MISMATCH'
        const receiptNumber = `INV-${saleId.slice(0, 8).toUpperCase() || Date.now().toString().slice(-8)}`
        const warnings: string[] = rpcResult.warnings

        // Financial traceability writes (best-effort; billing must not fail after DB transaction success).
        const receiptInsert = await supabase.from('pos_receipts').insert({
            tenant_id: session.tenantId,
            sale_id: saleId,
            branch_id: data.branchId,
            cashier_id: session.id,
            customer_id: data.customerId ?? null,
            receipt_number: receiptNumber,
            subtotal,
            tax,
            total: expectedTotal,
            paid_total: paidTotal,
            variance,
            status,
            payment_breakdown: data.payments,
        })

        if (receiptInsert.error) {
            if (isMissingOpsLedgerError(receiptInsert.error)) {
                warnings.push('POS receipt log table missing; run operations-ledgers SQL.')
            } else {
                throw receiptInsert.error
            }
        }

        const reconInsert = await supabase.from('payment_reconciliation_logs').insert({
            tenant_id: session.tenantId,
            sale_id: saleId,
            expected_total: expectedTotal,
            paid_total: paidTotal,
            variance,
            status,
            payment_breakdown: data.payments,
            notes: status === 'BALANCED' ? 'Auto-matched at checkout' : 'Variance detected during checkout',
        })

        if (reconInsert.error) {
            if (isMissingOpsLedgerError(reconInsert.error)) {
                warnings.push('Payment reconciliation log table missing; run operations-ledgers SQL.')
            } else {
                throw reconInsert.error
            }
        }

        const movementLog = await recordSaleInventoryMovements(saleId)
        if (!movementLog.success && movementLog.error) {
            if (isMissingOpsLedgerMessage(movementLog.error)) {
                warnings.push('Inventory movement log table missing; run operations-ledgers SQL.')
            } else {
                return { success: false, error: movementLog.error }
            }
        }

        revalidatePath('/pos')
        revalidatePath('/sales')
        revalidatePath('/dashboard')
        revalidatePath('/reports')

        return {
            success: true,
            data: {
                ...payload,
                sale_id: saleId,
                receipt_number: receiptNumber,
                reconciliation_status: status,
                warnings,
            },
        }
    } catch (error: unknown) {
        console.error('createSale error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to process sale') }
    }
}

type SupabaseRpcClient = Awaited<ReturnType<typeof createClient>>

type RpcRunResult = {
    data: unknown
    error: { message: string } | null
    warnings: string[]
}

async function runCreateSaleTransaction(
    supabase: SupabaseRpcClient,
    data: CreateSaleData,
    cashierId: string
): Promise<RpcRunResult> {
    const warnings: string[] = []

    const modernPayload = {
        p_branch_id: data.branchId,
        p_cashier_id: cashierId,
        p_customer_id: data.customerId || null,
        p_payments: data.payments,
        p_open_shift_id: data.shiftId,
        p_items: data.items,
    }

    const modernResult = await supabase.rpc('create_sale_transaction', modernPayload)
    if (!modernResult.error) {
        return { data: modernResult.data, error: null, warnings }
    }

    if (!isLegacyRpcSignatureError(modernResult.error)) {
        return { data: modernResult.data, error: modernResult.error, warnings }
    }

    warnings.push('Using legacy POS RPC signature. Run split-payments and credit SQL for full split support.')

    const primaryMode = deriveLegacyPaymentMode(data.payments)
    const legacyPayload = {
        p_branch_id: data.branchId,
        p_cashier_id: cashierId,
        p_customer_id: data.customerId || null,
        p_payment_mode: primaryMode,
        p_open_shift_id: data.shiftId,
        p_items: data.items,
    }

    const legacyResult = await supabase.rpc('create_sale_transaction', legacyPayload)
    if (legacyResult.error) {
        return { data: legacyResult.data, error: legacyResult.error, warnings }
    }

    return { data: legacyResult.data, error: null, warnings }
}

function deriveLegacyPaymentMode(payments: PaymentItem[]): string {
    if (payments.length === 0) return 'CARD'
    if (payments.length === 1) return String(payments[0]?.mode || 'CARD')
    return 'SPLIT'
}

function validateSalePayload(data: CreateSaleData): string | null {
    if (!isUuid(data.branchId)) return 'Invalid branch id for sale request.'
    if (!isUuid(data.shiftId)) return 'Invalid shift id for sale request.'
    if (data.customerId && !isUuid(data.customerId)) return 'Invalid customer id for sale request.'
    if (!Array.isArray(data.items) || data.items.length === 0) return 'Cart is empty.'

    for (const item of data.items) {
        if (!isUuid(String(item.product_id ?? ''))) return 'Invalid product id in cart.'
        if (!Number.isFinite(item.quantity) || Number(item.quantity) <= 0) return 'Invalid quantity in cart.'
        if (!Number.isFinite(item.price) || Number(item.price) < 0) return 'Invalid price in cart.'
    }

    if (!Array.isArray(data.payments) || data.payments.length === 0) return 'Payment details are missing.'
    const positivePayments = data.payments.filter((payment) => Number(payment.amount) > 0)
    if (positivePayments.length === 0) return 'Payment amount must be greater than zero.'
    return null
}

function isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function isLegacyRpcSignatureError(error: unknown): boolean {
    const maybeCode = String((error as { code?: string } | null)?.code ?? '')
    const maybeMessage = String((error as { message?: string } | null)?.message ?? '').toLowerCase()
    return (
        maybeCode === 'PGRST202' ||
        maybeCode === '42883' ||
        maybeMessage.includes('create_sale_transaction') ||
        maybeMessage.includes('p_payments')
    )
}

function isMissingOpsLedgerError(error: unknown): boolean {
    const maybeCode = (error as { code?: string } | null)?.code
    const maybeMessage = String((error as { message?: string } | null)?.message ?? '')
    return (
        maybeCode === '42P01' ||
        maybeCode === 'PGRST205' ||
        maybeMessage.includes('Could not find the table') ||
        maybeMessage.includes('does not exist')
    )
}

function isMissingOpsLedgerMessage(message: string): boolean {
    const text = message.toLowerCase()
    return text.includes('not deployed') || text.includes('missing') || text.includes('does not exist')
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    const maybeAny = error as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown } | null
    const maybeMessage = maybeAny?.message
    if (typeof maybeMessage === 'string' && maybeMessage.trim().length > 0) return maybeMessage

    const details = typeof maybeAny?.details === 'string' ? maybeAny.details : ''
    const hint = typeof maybeAny?.hint === 'string' ? maybeAny.hint : ''
    const code = typeof maybeAny?.code === 'string' ? maybeAny.code : ''

    const merged = [code, details, hint].filter(Boolean).join(' | ')
    if (merged) return merged
    return fallback
}
