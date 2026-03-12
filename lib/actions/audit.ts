'use server'

import { requireAuth } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type AuditEvent = {
    id: string
    actor: string
    action: string
    module: string
    branch: string
    at: string
    ip: string
    device: string
    risk: 'Low' | 'Medium' | 'High'
}

export async function getAuditEvents(limit = 60): Promise<ActionResponse<AuditEvent[]>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const [salesRes, shiftsRes, expensesRes, branchesRes] = await Promise.all([
            supabase
                .from('sales')
                .select('id,branch_id,cashier_id,total,payment_mode,created_at')
                .eq('tenant_id', session.tenantId)
                .order('created_at', { ascending: false })
                .limit(limit),
            supabase
                .from('shifts')
                .select('id,branch_id,cashier_id,status,opened_at,closed_at')
                .eq('tenant_id', session.tenantId)
                .order('opened_at', { ascending: false })
                .limit(limit),
            supabase
                .from('expenses')
                .select('id,branch_id,title,amount,created_at')
                .eq('tenant_id', session.tenantId)
                .order('created_at', { ascending: false })
                .limit(limit),
            supabase.from('branches').select('id,name').eq('tenant_id', session.tenantId),
        ])

        if (salesRes.error) throw salesRes.error
        if (shiftsRes.error) throw shiftsRes.error
        if (expensesRes.error) throw expensesRes.error
        if (branchesRes.error) throw branchesRes.error

        const branchNameById = new Map<string, string>()
        ;(branchesRes.data ?? []).forEach((branch) => {
            branchNameById.set(String(branch.id), String(branch.name))
        })

        const events: AuditEvent[] = []

        ;(salesRes.data ?? []).forEach((sale) => {
            const total = Number(sale.total ?? 0)
            const isCredit = String(sale.payment_mode ?? '').toUpperCase() === 'CREDIT'
            const risk: AuditEvent['risk'] = total > 20000 || (isCredit && total > 8000) ? 'Medium' : 'Low'
            events.push({
                id: `S-${String(sale.id).slice(0, 6).toUpperCase()}`,
                actor: `Cashier ${String(sale.cashier_id ?? '').slice(0, 6) || 'System'}`,
                action: `Processed sale ${String(sale.id).slice(0, 6)} (${Math.round(total)})`,
                module: 'POS',
                branch: branchNameById.get(String(sale.branch_id ?? '')) ?? 'Main',
                at: new Date(String(sale.created_at)).toISOString().slice(0, 16).replace('T', ' '),
                ip: 'N/A',
                device: 'POS Terminal',
                risk,
            })
        })

        ;(shiftsRes.data ?? []).forEach((shift) => {
            const action = String(shift.status ?? '') === 'closed' ? 'Closed shift' : 'Opened shift'
            const atSource = shift.closed_at ?? shift.opened_at
            events.push({
                id: `H-${String(shift.id).slice(0, 6).toUpperCase()}`,
                actor: `Cashier ${String(shift.cashier_id ?? '').slice(0, 6) || 'System'}`,
                action: `${action} ${String(shift.id).slice(0, 6)}`,
                module: 'Shift',
                branch: branchNameById.get(String(shift.branch_id ?? '')) ?? 'Main',
                at: new Date(String(atSource ?? new Date().toISOString())).toISOString().slice(0, 16).replace('T', ' '),
                ip: 'N/A',
                device: 'POS Terminal',
                risk: action.includes('Closed') ? 'Low' : 'Medium',
            })
        })

        ;(expensesRes.data ?? []).forEach((expense) => {
            const amount = Number(expense.amount ?? 0)
            events.push({
                id: `E-${String(expense.id).slice(0, 6).toUpperCase()}`,
                actor: 'Finance',
                action: `Recorded expense: ${String(expense.title ?? 'Expense')}`,
                module: 'Expenses',
                branch: branchNameById.get(String(expense.branch_id ?? '')) ?? 'Main',
                at: new Date(String(expense.created_at)).toISOString().slice(0, 16).replace('T', ' '),
                ip: 'N/A',
                device: 'Web',
                risk: amount > 10000 ? 'Medium' : 'Low',
            })
        })

        events.sort((a, b) => (a.at > b.at ? -1 : 1))
        return { success: true, data: events.slice(0, limit) }
    } catch (error: unknown) {
        console.error('getAuditEvents error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch audit events') }
    }
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}
