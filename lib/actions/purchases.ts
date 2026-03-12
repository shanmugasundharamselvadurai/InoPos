'use server'

import { revalidatePath } from 'next/cache'

import { requireAuth } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type PurchaseWorkspacePayload = {
    products: Array<Record<string, unknown>>
    branches: Array<Record<string, unknown>>
}

type PurchaseLineInput = {
    productId?: string | null
    name: string
    barcode?: string
    qty: number
    cost: number
    tax: number
    salePrice: number
}

type CommitPurchaseInput = {
    branchId?: string | null
    supplierName?: string
    billNo?: string
    purchaseDate?: string
    paymentMode?: 'Credit' | 'Cash' | 'Partial'
    remarks?: string
    lines: PurchaseLineInput[]
}

type CommitPurchaseResult = {
    createdProducts: number
    updatedProducts: number
    movementEntries: number
    totalLines: number
    subtotal: number
    taxTotal: number
    grandTotal: number
    warnings: string[]
}

type SavePurchaseDraftResult = {
    draftId: string
    savedAt: string
}

const PURCHASE_DRAFTS_TABLE = 'purchase_drafts'

export async function getPurchaseWorkspace(): Promise<ActionResponse<PurchaseWorkspacePayload>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const [productsPrimaryRes, branchesRes] = await Promise.all([
            supabase
                .from('products')
                .select('id,name,sku,price,cost_price,stock,tax_rate,branch_id,category')
                .eq('tenant_id', session.tenantId)
                .order('name', { ascending: true }),
            supabase.from('branches').select('id,name').eq('tenant_id', session.tenantId).order('name', { ascending: true }),
        ])

        let productsRows = (productsPrimaryRes.data ?? []) as Array<Record<string, unknown>>
        let productsError = productsPrimaryRes.error as { code?: string; message?: string } | null

        if (productsError && isMissingColumnError(productsError)) {
            const fallbackProductsRes = await supabase
                .from('products')
                .select('id,name,sku,price,cost_price,stock,tax_rate,branch_id')
                .eq('tenant_id', session.tenantId)
                .order('name', { ascending: true })
            productsRows = (fallbackProductsRes.data ?? []) as Array<Record<string, unknown>>
            productsError = fallbackProductsRes.error as { code?: string; message?: string } | null
        }

        if (productsError) throw productsError
        if (branchesRes.error) throw branchesRes.error

        return {
            success: true,
            data: {
                products: productsRows,
                branches: (branchesRes.data ?? []) as Array<Record<string, unknown>>,
            },
        }
    } catch (error: unknown) {
        console.error('getPurchaseWorkspace error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to load purchase workspace') }
    }
}

export async function savePurchaseDraft(input: CommitPurchaseInput): Promise<ActionResponse<SavePurchaseDraftResult>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const safeLines = Array.isArray(input.lines)
            ? input.lines
                  .filter((line) => line.name.trim().length > 0)
                  .map((line) => ({
                      productId: line.productId ?? null,
                      name: line.name.trim(),
                      barcode: line.barcode?.trim() ?? '',
                      qty: Math.max(1, Number(line.qty || 0)),
                      cost: Math.max(0, Number(line.cost || 0)),
                      tax: Math.max(0, Number(line.tax || 0)),
                      salePrice: Math.max(0, Number(line.salePrice || 0)),
                  }))
            : []

        if (safeLines.length === 0) {
            return { success: false, error: 'Cannot save empty draft. Add at least one line item.' }
        }

        const subtotal = safeLines.reduce((sum, line) => sum + line.cost * line.qty, 0)
        const taxTotal = safeLines.reduce((sum, line) => sum + line.cost * line.qty * (line.tax / 100), 0)
        const grandTotal = subtotal + taxTotal
        const purchaseAtIso = normalizePurchaseDate(input.purchaseDate)

        const { data, error } = await supabase
            .from(PURCHASE_DRAFTS_TABLE)
            .insert({
                tenant_id: session.tenantId,
                branch_id: session.branchId ?? input.branchId ?? null,
                supplier_name: input.supplierName?.trim() || null,
                bill_no: input.billNo?.trim() || null,
                purchase_date: purchaseAtIso ?? null,
                payment_mode: input.paymentMode ?? 'Credit',
                remarks: input.remarks?.trim() || null,
                lines_json: safeLines,
                line_count: safeLines.length,
                subtotal,
                tax_total: taxTotal,
                grand_total: grandTotal,
                status: 'DRAFT',
                saved_by: session.id,
            })
            .select('id,created_at,updated_at')
            .single()

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: false, error: 'Purchase drafts table is not deployed yet. Run purchase draft migration first.' }
            }
            if (isMissingColumnError(error)) {
                return { success: false, error: 'Purchase drafts schema mismatch. Apply latest draft migration and retry.' }
            }
            throw error
        }

        revalidatePath('/purchases')
        return {
            success: true,
            data: {
                draftId: String(data.id ?? ''),
                savedAt: String(data.updated_at ?? data.created_at ?? new Date().toISOString()),
            },
        }
    } catch (error: unknown) {
        console.error('savePurchaseDraft error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to save purchase draft') }
    }
}

export async function commitPurchaseEntry(input: CommitPurchaseInput): Promise<ActionResponse<CommitPurchaseResult>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        if (!Array.isArray(input.lines) || input.lines.length === 0) {
            return { success: false, error: 'At least one purchase line is required.' }
        }

        const finalBranchId = session.branchId ?? input.branchId ?? null
        let createdProducts = 0
        let updatedProducts = 0
        let movementEntries = 0
        const warnings: string[] = []
        const referenceId = input.billNo?.trim() || `PUR-${Date.now()}`
        const purchaseAtIso = normalizePurchaseDate(input.purchaseDate)
        const reason = buildPurchaseReason(input)

        for (const line of input.lines) {
            if (!line.name.trim() || line.qty <= 0) continue

            const qty = Math.max(1, Number(line.qty || 0))
            const cost = Math.max(0, Number(line.cost || 0))
            const tax = Math.max(0, Number(line.tax || 0))
            const salePrice = Math.max(0, Number(line.salePrice || 0))
            const barcode = (line.barcode ?? '').trim() || null

            let targetProduct: Record<string, unknown> | null = null

            if (line.productId) {
                const { data } = await supabase
                    .from('products')
                    .select('id,stock')
                    .eq('tenant_id', session.tenantId)
                    .eq('id', line.productId)
                    .maybeSingle()
                targetProduct = (data ?? null) as Record<string, unknown> | null
            }

            if (!targetProduct && barcode) {
                const { data } = await supabase
                    .from('products')
                    .select('id,stock')
                    .eq('tenant_id', session.tenantId)
                    .eq('sku', barcode)
                    .maybeSingle()
                targetProduct = (data ?? null) as Record<string, unknown> | null
            }

            if (!targetProduct) {
                const { data: createdProduct, error: createError } = await supabase
                    .from('products')
                    .insert({
                    tenant_id: session.tenantId,
                    branch_id: finalBranchId,
                    name: line.name.trim(),
                    sku: barcode,
                    price: salePrice,
                    cost_price: cost,
                    stock: qty,
                    tax_rate: tax,
                })
                    .select('id,stock')
                    .single()

                if (createError) throw createError
                createdProducts += 1

                const movementInsert = await supabase.from('inventory_movements').insert({
                    tenant_id: session.tenantId,
                    product_id: String(createdProduct.id),
                    movement_type: 'PURCHASE',
                    quantity: qty,
                    before_stock: 0,
                    after_stock: Number(createdProduct.stock ?? qty),
                    branch_id: finalBranchId,
                    source_branch: input.supplierName?.trim() || null,
                    destination_branch: null,
                    reference_id: referenceId,
                    reason,
                    created_by: session.id,
                    created_at: purchaseAtIso ?? undefined,
                })

                if (movementInsert.error) {
                    if (isMissingRelationError(movementInsert.error)) {
                        warnings.push('Inventory movement ledger table missing. Run operations-ledgers SQL.')
                    } else {
                        throw movementInsert.error
                    }
                } else {
                    movementEntries += 1
                }
                continue
            }

            const currentStock = Number(targetProduct.stock ?? 0)
            const afterStock = currentStock + qty
            const { error: updateError } = await supabase
                .from('products')
                .update({
                    branch_id: finalBranchId,
                    cost_price: cost,
                    price: salePrice,
                    tax_rate: tax,
                    stock: afterStock,
                })
                .eq('id', String(targetProduct.id))
                .eq('tenant_id', session.tenantId)

            if (updateError) throw updateError

            const movementInsert = await supabase.from('inventory_movements').insert({
                tenant_id: session.tenantId,
                product_id: String(targetProduct.id),
                movement_type: 'PURCHASE',
                quantity: qty,
                before_stock: currentStock,
                after_stock: afterStock,
                branch_id: finalBranchId,
                source_branch: input.supplierName?.trim() || null,
                destination_branch: null,
                reference_id: referenceId,
                reason,
                created_by: session.id,
                created_at: purchaseAtIso ?? undefined,
            })

            if (movementInsert.error) {
                if (isMissingRelationError(movementInsert.error)) {
                    warnings.push('Inventory movement ledger table missing. Run operations-ledgers SQL.')
                } else {
                    throw movementInsert.error
                }
            } else {
                movementEntries += 1
            }
            updatedProducts += 1
        }

        const subtotal = input.lines.reduce((sum, line) => sum + Math.max(0, Number(line.cost || 0)) * Math.max(1, Number(line.qty || 0)), 0)
        const taxTotal = input.lines.reduce(
            (sum, line) => sum + Math.max(0, Number(line.cost || 0)) * Math.max(1, Number(line.qty || 0)) * (Math.max(0, Number(line.tax || 0)) / 100),
            0
        )
        const grandTotal = subtotal + taxTotal

        const { error: expenseError } = await supabase.from('expenses').insert({
            tenant_id: session.tenantId,
            branch_id: finalBranchId,
            title: `Purchase ${input.billNo?.trim() || new Date().toISOString().slice(0, 10)}`,
            amount: grandTotal,
        })
        if (expenseError) throw expenseError

        revalidatePath('/purchases')
        revalidatePath('/inventory')
        revalidatePath('/expenses')

        return {
            success: true,
            data: {
                createdProducts,
                updatedProducts,
                movementEntries,
                totalLines: input.lines.length,
                subtotal,
                taxTotal,
                grandTotal,
                warnings: Array.from(new Set(warnings)),
            },
        }
    } catch (error: unknown) {
        console.error('commitPurchaseEntry error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to commit purchase entry') }
    }
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    const maybeMessage = (error as { message?: string } | null)?.message
    if (typeof maybeMessage === 'string' && maybeMessage.trim().length > 0) return maybeMessage
    return fallback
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

function isMissingColumnError(error: unknown): boolean {
    const maybeCode = (error as { code?: string } | null)?.code
    return maybeCode === '42703'
}

function normalizePurchaseDate(value?: string): string | null {
    if (!value) return null
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) return null
    return parsed.toISOString()
}

function buildPurchaseReason(input: CommitPurchaseInput): string {
    const mode = input.paymentMode ?? 'Credit'
    const supplier = input.supplierName?.trim()
    const remarks = input.remarks?.trim()
    const chunks = [`Purchase entry (${mode})`]
    if (supplier) chunks.push(`Supplier: ${supplier}`)
    if (remarks) chunks.push(`Notes: ${remarks}`)
    return chunks.join(' | ')
}
