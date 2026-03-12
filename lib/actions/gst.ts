'use server'

import { requireAuth } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type GstStatus = 'Verified' | 'Fix'

type GstInvoiceRow = {
    id: string
    saleId: string
    date: string
    customer: string
    gstin: string
    taxable: number
    cgst: number
    sgst: number
    status: GstStatus
    hsn: string
    items: number
}

type GstSummaryPayload = {
    rows: GstInvoiceRow[]
    b2bTaxable: number
    b2bTax: number
    b2bCount: number
    b2cTaxable: number
    b2cTax: number
    b2cCount: number
    hsnCodes: number
    totalItems: number
    errorCount: number
    totals: {
        taxable: number
        tax: number
    }
    filing: {
        period: string
        paid: boolean
        paidAt: string | null
        paymentRef: string | null
        amount: number
    }
}

const GST_REVIEW_TABLE = 'gst_invoice_reviews'
const GST_PAYMENTS_TABLE = 'gst_filing_payments'
let gstPaymentRefCounter = 0

export async function getGstSummary(periodLabel?: string): Promise<ActionResponse<GstSummaryPayload>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()
        const summary = await collectGstSummary(session.tenantId, supabase, periodLabel, true)
        return { success: true, data: summary }
    } catch (error: unknown) {
        console.error('getGstSummary error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to load GST summary') }
    }
}

export async function validateGstInvoices(periodLabel?: string): Promise<ActionResponse<{ validated: number; issues: number }>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const summary = await collectGstSummary(session.tenantId, supabase, periodLabel, false)
        const reviewRows = summary.rows
            .filter((row) => isUuid(row.saleId))
            .map((row) => ({
                tenant_id: session.tenantId,
                sale_id: row.saleId,
                status: row.status,
                reason: row.status === 'Fix' ? 'Validation failed: invalid GSTIN for high-value invoice.' : 'Validated successfully.',
                validated_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            }))

        if (reviewRows.length > 0) {
            const { error } = await supabase.from(GST_REVIEW_TABLE).upsert(reviewRows, { onConflict: 'tenant_id,sale_id' })
            if (error) {
                if (isMissingRelationError(error)) {
                    return { success: false, error: 'GST workflow tables missing. Run supabase/gst-workflow.sql and retry.' }
                }
                throw error
            }
        }

        return {
            success: true,
            data: {
                validated: reviewRows.length,
                issues: summary.rows.filter((row) => row.status === 'Fix').length,
            },
        }
    } catch (error: unknown) {
        console.error('validateGstInvoices error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to validate GST invoices') }
    }
}

export async function markGstInvoiceVerified(saleId: string): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        if (!isUuid(saleId)) {
            return { success: false, error: 'Invalid invoice reference.' }
        }

        const supabase = await createClient()
        const { error } = await supabase.from(GST_REVIEW_TABLE).upsert(
            {
                tenant_id: session.tenantId,
                sale_id: saleId,
                status: 'Verified',
                reason: 'Marked verified manually by operator.',
                validated_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'tenant_id,sale_id' }
        )

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: false, error: 'GST workflow tables missing. Run supabase/gst-workflow.sql and retry.' }
            }
            throw error
        }

        return { success: true }
    } catch (error: unknown) {
        console.error('markGstInvoiceVerified error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to update invoice status') }
    }
}

export async function payGstDue(periodLabel?: string): Promise<ActionResponse<{ paymentRef: string; amount: number; paidAt: string }>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()
        const summary = await collectGstSummary(session.tenantId, supabase, periodLabel, true)

        if (summary.errorCount > 0) {
            return { success: false, error: `Resolve ${summary.errorCount} GST issue(s) before payment.` }
        }

        const taxable = Number(summary.totals.taxable.toFixed(2))
        const tax = Number(summary.totals.tax.toFixed(2))
        const total = Number((taxable + tax).toFixed(2))
        const paidAt = new Date().toISOString()
        const paymentRef = buildPaymentReference()

        const { error } = await supabase.from(GST_PAYMENTS_TABLE).insert({
            tenant_id: session.tenantId,
            period_label: summary.filing.period,
            taxable_amount: taxable,
            tax_amount: tax,
            total_amount: total,
            payment_ref: paymentRef,
            status: 'PAID',
            paid_at: paidAt,
        })

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: false, error: 'GST workflow tables missing. Run supabase/gst-workflow.sql and retry.' }
            }
            throw error
        }

        return { success: true, data: { paymentRef, amount: total, paidAt } }
    } catch (error: unknown) {
        console.error('payGstDue error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to record GST payment') }
    }
}

async function collectGstSummary(
    tenantId: string,
    supabase: Awaited<ReturnType<typeof createClient>>,
    periodLabel?: string,
    applyReviewOverrides = true
): Promise<GstSummaryPayload> {
    const periodRange = parsePeriodRange(periodLabel)
    const period = normalizePeriodLabel(periodLabel)

    let salesQuery = supabase
        .from('sales')
        .select('id,customer_id,subtotal,tax,total,created_at')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false })

    if (periodRange) {
        salesQuery = salesQuery.gte('created_at', periodRange.start.toISOString()).lt('created_at', periodRange.end.toISOString())
    }

    const [salesRes, customersPrimaryRes, saleItemsRes, reviewsRes, paymentRes] = await Promise.all([
        salesQuery,
        supabase.from('customers').select('id,name,phone,gstin').eq('tenant_id', tenantId),
        supabase.from('sale_items').select('sale_id,product_id,quantity'),
        getOptionalRows(supabase.from(GST_REVIEW_TABLE).select('sale_id,status').eq('tenant_id', tenantId)),
        getOptionalSingle(
            supabase
                .from(GST_PAYMENTS_TABLE)
                .select('status,paid_at,total_amount,payment_ref')
                .eq('tenant_id', tenantId)
                .eq('period_label', period)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle()
        ),
    ])

    if (salesRes.error) throw salesRes.error
    if (saleItemsRes.error) throw saleItemsRes.error

    let customersRows = (customersPrimaryRes.data ?? []) as Array<Record<string, unknown>>
    if (customersPrimaryRes.error && isMissingColumnError(customersPrimaryRes.error)) {
        const customersFallbackRes = await supabase.from('customers').select('id,name,phone').eq('tenant_id', tenantId)
        if (customersFallbackRes.error) throw customersFallbackRes.error
        customersRows = (customersFallbackRes.data ?? []) as Array<Record<string, unknown>>
    } else if (customersPrimaryRes.error) {
        throw customersPrimaryRes.error
    }

    let productRows: Array<Record<string, unknown>> = []
    const productsPrimaryRes = await supabase.from('products').select('id,hsn_code,category,name').eq('tenant_id', tenantId)
    if (productsPrimaryRes.error && isMissingColumnError(productsPrimaryRes.error)) {
        const productsFallbackRes = await supabase.from('products').select('id,category,name').eq('tenant_id', tenantId)
        if (productsFallbackRes.error && !isMissingColumnError(productsFallbackRes.error)) throw productsFallbackRes.error
        if (!productsFallbackRes.error) {
            productRows = (productsFallbackRes.data ?? []) as Array<Record<string, unknown>>
        } else {
            const productsNameOnlyRes = await supabase.from('products').select('id,name').eq('tenant_id', tenantId)
            if (productsNameOnlyRes.error) throw productsNameOnlyRes.error
            productRows = (productsNameOnlyRes.data ?? []) as Array<Record<string, unknown>>
        }
    } else if (productsPrimaryRes.error) {
        throw productsPrimaryRes.error
    } else {
        productRows = (productsPrimaryRes.data ?? []) as Array<Record<string, unknown>>
    }

    const reviewStatusBySaleId = new Map<string, GstStatus>()
    if (applyReviewOverrides && reviewsRes.available) {
        reviewsRes.rows.forEach((row) => {
            const saleId = String(row.sale_id ?? '')
            const status = String(row.status ?? '').toLowerCase()
            if (!saleId) return
            reviewStatusBySaleId.set(saleId, status === 'fix' ? 'Fix' : 'Verified')
        })
    }

    const customerById = new Map<string, { name: string; phone: string; gstin: string }>()
    customersRows.forEach((row) => {
        customerById.set(String(row.id), {
            name: String(row.name ?? 'Walk-in Customer'),
            phone: String(row.phone ?? ''),
            gstin: String(row.gstin ?? '').toUpperCase().trim(),
        })
    })

    const itemsBySaleId = new Map<string, number>()
    const hsnBySaleId = new Map<string, string>()
    const productMeta = new Map<string, { hsn: string; category: string; name: string }>()
    productRows.forEach((row) => {
        const productId = String(row.id ?? '')
        if (!productId) return
        productMeta.set(productId, {
            hsn: String(row.hsn_code ?? '').trim(),
            category: String(row.category ?? '').trim(),
            name: String(row.name ?? '').trim(),
        })
    })

    ;((saleItemsRes.data ?? []) as Array<Record<string, unknown>>).forEach((row) => {
        const saleId = String(row.sale_id ?? '')
        if (!saleId) return
        const current = itemsBySaleId.get(saleId) ?? 0
        const qty = Math.max(1, Number(row.quantity ?? 1))
        itemsBySaleId.set(saleId, current + qty)

        const productId = String(row.product_id ?? '')
        if (!productId) return
        const meta = productMeta.get(productId)
        if (!meta) return

        const directHsn = meta.hsn.toUpperCase()
        const resolvedHsn = directHsn.length >= 4 ? directHsn.slice(0, 4) : mapHsnCode(meta.category || meta.name)
        const existing = hsnBySaleId.get(saleId)
        if (!existing || existing === '8471') hsnBySaleId.set(saleId, resolvedHsn)
    })

    const rows = ((salesRes.data ?? []) as Array<Record<string, unknown>>).map((row, idx) => {
        const saleId = String(row.id ?? '')
        const customerId = String(row.customer_id ?? '')
        const customer = customerById.get(customerId) ?? { name: 'Walk-in Customer', phone: '', gstin: '' }
        const subtotal = Number(row.subtotal ?? Math.max(0, Number(row.total ?? 0) - Number(row.tax ?? 0)))
        const tax = Number(row.tax ?? 0)
        const cgst = Number((tax / 2).toFixed(2))
        const sgst = Number((tax - cgst).toFixed(2))
        const gstin = normalizeGstin(customer.gstin)
        const computedStatus: GstStatus = gstin === 'INVALID GSTIN' && subtotal >= 50000 ? 'Fix' : 'Verified'
        const status = reviewStatusBySaleId.get(saleId) ?? computedStatus
        const hsn = hsnBySaleId.get(saleId) ?? mapHsnCode(customer.name || `${idx}`)
        const items = itemsBySaleId.get(saleId) ?? 1

        return {
            id: `INV-${saleId.slice(0, 8).toUpperCase() || `AUTO-${idx + 1}`}`,
            saleId,
            date: String(row.created_at ?? new Date().toISOString()).slice(0, 10),
            customer: customer.name,
            gstin,
            taxable: Number(subtotal.toFixed(2)),
            cgst,
            sgst,
            status,
            hsn,
            items,
        } satisfies GstInvoiceRow
    })

    const b2bRows = rows.filter((row) => row.gstin !== 'INVALID GSTIN')
    const b2cRows = rows.filter((row) => row.gstin === 'INVALID GSTIN')
    const totals = rows.reduce(
        (acc, row) => {
            acc.taxable += row.taxable
            acc.tax += row.cgst + row.sgst
            return acc
        },
        { taxable: 0, tax: 0 }
    )

    const totalPayable = Number((totals.taxable + totals.tax).toFixed(2))
    const paymentStatus = String(paymentRes.value?.status ?? '').toUpperCase()
    const paid = paymentRes.available && paymentStatus === 'PAID'

    return {
        rows,
        b2bTaxable: sumTaxable(b2bRows),
        b2bTax: sumTax(b2bRows),
        b2bCount: b2bRows.length,
        b2cTaxable: sumTaxable(b2cRows),
        b2cTax: sumTax(b2cRows),
        b2cCount: b2cRows.length,
        hsnCodes: new Set(rows.map((row) => row.hsn)).size,
        totalItems: rows.reduce((sum, row) => sum + row.items, 0),
        errorCount: rows.filter((row) => row.status === 'Fix').length,
        totals: {
            taxable: Number(totals.taxable.toFixed(2)),
            tax: Number(totals.tax.toFixed(2)),
        },
        filing: {
            period,
            paid,
            paidAt: paid ? String(paymentRes.value?.paid_at ?? null) : null,
            paymentRef: paid ? String(paymentRes.value?.payment_ref ?? '') : null,
            amount: paid ? Number(paymentRes.value?.total_amount ?? totalPayable) : totalPayable,
        },
    }
}

function parsePeriodRange(periodLabel?: string): { start: Date; end: Date } | null {
    if (!periodLabel) return null
    const parsed = new Date(`01 ${periodLabel}`)
    if (Number.isNaN(parsed.getTime())) return null
    const start = new Date(parsed.getFullYear(), parsed.getMonth(), 1, 0, 0, 0, 0)
    const end = new Date(parsed.getFullYear(), parsed.getMonth() + 1, 1, 0, 0, 0, 0)
    return { start, end }
}

function normalizePeriodLabel(periodLabel?: string): string {
    const parsed = parsePeriodRange(periodLabel)
    const source = parsed?.start ?? new Date()
    return source.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

function normalizeGstin(value: string): string {
    const cleaned = value.toUpperCase().trim()
    if (!cleaned) return 'INVALID GSTIN'
    const gstinRegex = /^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]Z[0-9A-Z]$/
    return gstinRegex.test(cleaned) ? cleaned : 'INVALID GSTIN'
}

function mapHsnCode(seed: string): string {
    const value = seed.toLowerCase()
    if (value.includes('phone') || value.includes('mobile') || value.includes('sim')) return '8517'
    if (value.includes('tv') || value.includes('monitor') || value.includes('display')) return '8528'
    if (value.includes('furniture') || value.includes('chair') || value.includes('table')) return '9403'
    if (value.includes('food') || value.includes('grocery') || value.includes('snack')) return '2106'
    return '8471'
}

function sumTaxable(rows: GstInvoiceRow[]): number {
    return Number(rows.reduce((sum, row) => sum + row.taxable, 0).toFixed(2))
}

function sumTax(rows: GstInvoiceRow[]): number {
    return Number(rows.reduce((sum, row) => sum + row.cgst + row.sgst, 0).toFixed(2))
}

function buildPaymentReference(): string {
    gstPaymentRefCounter += 1
    return `GSTPAY-${Date.now()}-${gstPaymentRefCounter}`
}

function isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function isMissingColumnError(error: unknown): boolean {
    const code = (error as { code?: string } | null)?.code
    return code === '42703'
}

function isMissingRelationError(error: unknown): boolean {
    const code = (error as { code?: string } | null)?.code
    return code === '42P01'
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

async function getOptionalSingle(
    queryPromise: PromiseLike<{ data: Record<string, unknown> | null; error: { code?: string } | null }>
): Promise<{ value: Record<string, unknown> | null; available: boolean }> {
    const { data, error } = await queryPromise
    if (error) {
        if (isMissingRelationError(error)) return { value: null, available: false }
        throw error
    }
    return { value: data, available: true }
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}
