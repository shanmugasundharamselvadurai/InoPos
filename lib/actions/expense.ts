 'use server'

import { revalidatePath } from 'next/cache'

import { requireAuth } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type ExpenseCategoryInput = 'Rent' | 'Salaries' | 'Utilities' | 'Misc'
type ExpenseStatusInput = 'Paid' | 'Pending'
type PaymentModeInput = 'Bank' | 'UPI' | 'Cash' | 'Card'

type CreateExpenseInput = {
    title: string
    amount: number
    vendor?: string
    category?: ExpenseCategoryInput
    payment?: PaymentModeInput
    status?: ExpenseStatusInput
    date?: string
    branch_id?: string | null
}

export async function getExpenses(): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data, error } = await supabase
            .from('expenses')
            .select('*')
            .eq('tenant_id', session.tenantId)
            .order('created_at', { ascending: false })

        if (error) throw error
        return { success: true, data: data ?? [] }
    } catch (error: unknown) {
        console.error('getExpenses error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch expenses') }
    }
}

export async function createExpense(input: CreateExpenseInput): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const finalBranchId = session.branchId ?? input.branch_id ?? null
        const vendor = (input.vendor ?? '').trim() || null
        const category = normalizeCategoryForDb(input.category, input.title)
        const payment = normalizePaymentForDb(input.payment)
        const status = normalizeStatusForDb(input.status)
        const txnDate = normalizeDateForDb(input.date)

        const basePayload = {
            tenant_id: session.tenantId,
            branch_id: finalBranchId,
            title: input.title,
            amount: input.amount,
        }

        const extendedPayload = {
            ...basePayload,
            vendor,
            category,
            payment_mode: payment,
            status,
            txn_date: txnDate,
        }

        let result = await supabase.from('expenses').insert(extendedPayload).select('*').single()

        if (result.error && isMissingColumnError(result.error)) {
            result = await supabase.from('expenses').insert(basePayload).select('*').single()
        }

        if (result.error) throw result.error

        revalidatePath('/expenses')
        return { success: true, data: result.data }
    } catch (error: unknown) {
        console.error('createExpense error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to create expense') }
    }
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}

function normalizeCategoryForDb(category: ExpenseCategoryInput | undefined, title: string): string {
    if (!category) {
        const inferred = inferCategoryFromTitle(title)
        return inferred.toLowerCase()
    }
    const value = String(category).toLowerCase()
    if (value.includes('rent')) return 'rent'
    if (value.includes('salary')) return 'salaries'
    if (value.includes('utility')) return 'utilities'
    return 'misc'
}

function normalizeStatusForDb(status: ExpenseStatusInput | undefined): string {
    if (!status) return 'paid'
    return status === 'Pending' ? 'pending' : 'paid'
}

function normalizePaymentForDb(payment: PaymentModeInput | undefined): string {
    if (!payment) return 'bank'
    const value = String(payment).toLowerCase()
    if (value === 'upi') return 'upi'
    if (value === 'cash') return 'cash'
    if (value === 'card') return 'card'
    return 'bank'
}

function normalizeDateForDb(date: string | undefined): string {
    const trimmed = date?.trim()
    if (!trimmed) return new Date().toISOString().slice(0, 10)
    return trimmed
}

function inferCategoryFromTitle(title: string): ExpenseCategoryInput {
    const value = title.toLowerCase()
    if (value.includes('rent') || value.includes('lease')) return 'Rent'
    if (value.includes('salary') || value.includes('payroll') || value.includes('bonus')) return 'Salaries'
    if (value.includes('utility') || value.includes('electric') || value.includes('water')) return 'Utilities'
    return 'Misc'
}

function isMissingColumnError(error: { code?: string } | null): boolean {
    return (error?.code ?? '') === '42703'
}
