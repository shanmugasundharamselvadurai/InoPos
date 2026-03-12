'use server'

import { revalidatePath } from 'next/cache'

import { requireAuth } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type SupplierRow = {
    id: string
    name: string
    city: string | null
    contact: string | null
    outstanding_balance: number
    due_days: number
    created_at: string
}

type SupplierInvoiceRow = {
    id: string
    supplier_id: string
    invoice_code: string | null
    invoice_date: string | null
    description: string | null
    amount: number
    status: 'Paid' | 'Pending' | 'Overdue'
    payment_mode: 'Bank' | 'UPI' | 'Cash'
    created_at: string
}

type SuppliersSnapshot = {
    suppliers: SupplierRow[]
    invoices: SupplierInvoiceRow[]
    backendReady: boolean
}

type CreateSupplierInput = {
    name: string
    city?: string
    contact?: string
    outstanding?: number
}

type RecordSupplierPaymentInput = {
    supplierId: string
    amount: number
    mode?: 'Bank' | 'UPI' | 'Cash'
}

const SUPPLIERS_TABLE = 'suppliers'
const SUPPLIER_INVOICES_TABLE = 'supplier_invoices'

export async function getSuppliersSnapshot(): Promise<ActionResponse<SuppliersSnapshot>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data: suppliersData, error: suppliersError } = await supabase
            .from(SUPPLIERS_TABLE)
            .select('*')
            .eq('tenant_id', session.tenantId)
            .order('created_at', { ascending: false })

        if (suppliersError) {
            if (isMissingRelationError(suppliersError)) {
                return { success: true, data: { suppliers: [], invoices: [], backendReady: false } }
            }
            throw suppliersError
        }

        const { data: invoicesData, error: invoicesError } = await supabase
            .from(SUPPLIER_INVOICES_TABLE)
            .select('*')
            .eq('tenant_id', session.tenantId)
            .order('created_at', { ascending: false })
            .limit(200)

        if (invoicesError && !isMissingRelationError(invoicesError)) {
            throw invoicesError
        }

        return {
            success: true,
            data: {
                suppliers: (suppliersData ?? []) as SupplierRow[],
                invoices: ((invoicesError ? [] : invoicesData) ?? []) as SupplierInvoiceRow[],
                backendReady: !invoicesError || !isMissingRelationError(invoicesError),
            },
        }
    } catch (error: unknown) {
        console.error('getSuppliersSnapshot error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch supplier data') }
    }
}

export async function createSupplier(input: CreateSupplierInput): Promise<ActionResponse<SupplierRow>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data, error } = await supabase
            .from(SUPPLIERS_TABLE)
            .insert({
                tenant_id: session.tenantId,
                name: input.name,
                city: input.city ?? null,
                contact: input.contact ?? null,
                outstanding_balance: input.outstanding ?? 0,
                due_days: 2,
            })
            .select('*')
            .single()

        if (error) {
            if (isMissingRelationError(error)) {
                return { success: false, error: 'Suppliers backend table is not deployed yet. Run the suppliers migration first.' }
            }
            throw error
        }

        revalidatePath('/suppliers')
        return { success: true, data: data as SupplierRow }
    } catch (error: unknown) {
        console.error('createSupplier error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to create supplier') }
    }
}

export async function recordSupplierPayment(input: RecordSupplierPaymentInput): Promise<ActionResponse<{ supplier: SupplierRow; invoice: SupplierInvoiceRow }>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        if (input.amount <= 0) {
            return { success: false, error: 'Payment amount must be greater than zero.' }
        }

        const { data: supplier, error: supplierError } = await supabase
            .from(SUPPLIERS_TABLE)
            .select('*')
            .eq('tenant_id', session.tenantId)
            .eq('id', input.supplierId)
            .single()

        if (supplierError) {
            if (isMissingRelationError(supplierError)) {
                return { success: false, error: 'Suppliers backend table is not deployed yet. Run the suppliers migration first.' }
            }
            throw supplierError
        }

        const currentOutstanding = Number((supplier as Record<string, unknown>).outstanding_balance ?? 0)
        const nextOutstanding = Math.max(0, currentOutstanding - input.amount)

        const { data: updatedSupplier, error: updateError } = await supabase
            .from(SUPPLIERS_TABLE)
            .update({
                outstanding_balance: nextOutstanding,
                due_days: nextOutstanding <= 0 ? 15 : Number((supplier as Record<string, unknown>).due_days ?? 0),
            })
            .eq('id', input.supplierId)
            .select('*')
            .single()

        if (updateError) throw updateError

        const now = new Date()
        const invoiceCode = `INV-SUP-${String(now.getTime()).slice(-6)}`
        const { data: createdInvoice, error: invoiceError } = await supabase
            .from(SUPPLIER_INVOICES_TABLE)
            .insert({
                tenant_id: session.tenantId,
                supplier_id: input.supplierId,
                invoice_code: invoiceCode,
                invoice_date: now.toISOString().slice(0, 10),
                description: 'Payment posted',
                amount: input.amount,
                status: 'Paid',
                payment_mode: input.mode ?? 'Bank',
            })
            .select('*')
            .single()

        if (invoiceError) {
            if (isMissingRelationError(invoiceError)) {
                return { success: false, error: 'Supplier invoices table is not deployed yet. Run the suppliers migration first.' }
            }
            throw invoiceError
        }

        revalidatePath('/suppliers')
        return {
            success: true,
            data: {
                supplier: updatedSupplier as SupplierRow,
                invoice: createdInvoice as SupplierInvoiceRow,
            },
        }
    } catch (error: unknown) {
        console.error('recordSupplierPayment error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to record supplier payment') }
    }
}

function isMissingRelationError(error: unknown): boolean {
    const maybeCode = (error as { code?: string } | null)?.code
    return maybeCode === '42P01'
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}
