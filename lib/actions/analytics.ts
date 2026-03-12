'use server'

import { requireAuth } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type Period = 'Today' | 'Week' | 'Month'

type Summary = {
    revenue: number
    orders: number
    gst: number
    profit: number
    outstandingCredit: number
    lowStockAlerts: number
}

type SummaryDeltas = {
    revenuePct: number
    ordersPct: number
    outstandingCreditPct: number
    lowStockAlertsPct: number
}

type RevenuePoint = {
    time: string
    value: number
}

type PaymentMixRow = {
    name: string
    value: number
    color: string
}

type BranchPerformanceRow = {
    branch: string
    sales: number
    margin: number
    staff: number
}

type StaffPerformanceRow = {
    name: string
    bills: number
    revenue: number
    avgBill: number
}

type RecentTransactionRow = {
    id: string
    customer: string
    date: string
    amount: number
    status: 'Paid' | 'Pending'
}

type TopCategoryRow = {
    name: string
    value: number
    color: string
}

type AnalyticsPayload = {
    summary: Summary
    summaryDeltas: SummaryDeltas
    revenueByHour: RevenuePoint[]
    paymentMix: PaymentMixRow[]
    topCategories: TopCategoryRow[]
    branchPerformance: BranchPerformanceRow[]
    staffPerformance: StaffPerformanceRow[]
    recentTransactions: RecentTransactionRow[]
}

const PAYMENT_COLORS: Record<string, string> = {
    CASH: '#2f45ff',
    UPI: '#22c55e',
    CARD: '#f59e0b',
    CREDIT: '#8b5cf6',
}

const CATEGORY_COLORS = ['#2f45ff', '#5b6cff', '#22c8c8', '#a7b4c8']

const FALLBACK_COGS_RATIO = 0.62

const HOUR_BUCKETS = [
    { hour: 9, label: '09:00' },
    { hour: 10, label: '10:30' },
    { hour: 12, label: '12:00' },
    { hour: 13, label: '13:30' },
    { hour: 15, label: '15:00' },
    { hour: 16, label: '16:30' },
    { hour: 18, label: '18:00' },
    { hour: 19, label: '19:30' },
]

export async function getAnalyticsSnapshot(period: Period, branchFilter: string = 'All Branches'): Promise<ActionResponse<AnalyticsPayload>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()
        const periodWindow = getPeriodWindow(period)

        const [salesRes, previousSalesRes, customersRes, branchesRes, usersRes] = await Promise.all([
            supabase
                .from('sales')
                .select('id,branch_id,cashier_id,customer_id,subtotal,total,tax,payment_mode,created_at')
                .eq('tenant_id', session.tenantId)
                .gte('created_at', periodWindow.start.toISOString())
                .lt('created_at', periodWindow.end.toISOString())
                .order('created_at', { ascending: false }),
            supabase
                .from('sales')
                .select('id,branch_id,cashier_id,customer_id,subtotal,total,tax,payment_mode,created_at')
                .eq('tenant_id', session.tenantId)
                .gte('created_at', periodWindow.previousStart.toISOString())
                .lt('created_at', periodWindow.previousEnd.toISOString()),
            supabase.from('customers').select('id,name,credit_balance').eq('tenant_id', session.tenantId),
            supabase.from('branches').select('id,name,address').eq('tenant_id', session.tenantId),
            supabase.from('users').select('id,branch_id').eq('tenant_id', session.tenantId),
        ])

        if (salesRes.error) throw salesRes.error
        if (previousSalesRes.error) throw previousSalesRes.error
        if (customersRes.error) throw customersRes.error
        if (branchesRes.error) throw branchesRes.error
        if (usersRes.error) throw usersRes.error

        let productsRows: Array<Record<string, unknown>> = []
        const productsPrimaryRes = await supabase
            .from('products')
            .select('id,name,stock,cost_price,branch_id,category')
            .eq('tenant_id', session.tenantId)
        if (productsPrimaryRes.error && String(productsPrimaryRes.error.code ?? '') === '42703') {
            const productsFallbackRes = await supabase
                .from('products')
                .select('id,name,stock,cost_price,branch_id')
                .eq('tenant_id', session.tenantId)
            if (productsFallbackRes.error) throw productsFallbackRes.error
            productsRows = (productsFallbackRes.data ?? []) as Array<Record<string, unknown>>
        } else if (productsPrimaryRes.error) {
            throw productsPrimaryRes.error
        } else {
            productsRows = (productsPrimaryRes.data ?? []) as Array<Record<string, unknown>>
        }

        const branches = (branchesRes.data ?? []) as Array<Record<string, unknown>>
        const branchIdByName = new Map<string, string>()
        branches.forEach((branch) => {
            branchIdByName.set(String(branch.name ?? ''), String(branch.id ?? ''))
        })

        const selectedBranchId =
            branchFilter !== 'All Branches'
                ? branchIdByName.get(branchFilter) ?? null
                : null

        const sales = ((salesRes.data ?? []) as Array<Record<string, unknown>>).filter((row) => {
            if (!selectedBranchId) return true
            return String(row.branch_id ?? '') === selectedBranchId
        })
        const previousSales = ((previousSalesRes.data ?? []) as Array<Record<string, unknown>>).filter((row) => {
            if (!selectedBranchId) return true
            return String(row.branch_id ?? '') === selectedBranchId
        })
        const saleIdSet = new Set(
            sales
                .map((row) => String(row.id ?? ''))
                .filter((value) => value.length > 0)
        )

        const [payments, expenses, saleItems] = await Promise.all([
            getOptionalRows(
                supabase
                    .from('sale_payments')
                    .select('sale_id,payment_mode,amount,created_at')
                    .eq('tenant_id', session.tenantId)
                    .gte('created_at', periodWindow.start.toISOString())
                    .lt('created_at', periodWindow.end.toISOString())
            ),
            getOptionalRows(
                supabase
                    .from('expenses')
                    .select('id,amount,branch_id,created_at')
                    .eq('tenant_id', session.tenantId)
                    .gte('created_at', periodWindow.start.toISOString())
                    .lt('created_at', periodWindow.end.toISOString())
            ),
            saleIdSet.size > 0
                ? getOptionalRows(supabase.from('sale_items').select('sale_id,product_id,quantity,price').in('sale_id', Array.from(saleIdSet)))
                : Promise.resolve([]),
        ])

        const filteredPayments = payments.filter((row) => {
            const saleId = String(row.sale_id ?? '')
            return saleIdSet.size === 0 || saleIdSet.has(saleId)
        })
        const filteredExpenses = expenses.filter((row) => {
            if (!selectedBranchId) return true
            return String(row.branch_id ?? '') === selectedBranchId
        })

        const customers = (customersRes.data ?? []) as Array<Record<string, unknown>>
        const products = productsRows
        const users = (usersRes.data ?? []) as Array<Record<string, unknown>>
        const productCostById = new Map<string, number>()
        const productCategoryById = new Map<string, string>()
        products.forEach((product) => {
            productCostById.set(String(product.id ?? ''), Number(product.cost_price ?? 0))
            productCategoryById.set(String(product.id ?? ''), normalizeCategory(String(product.category ?? ''), String(product.name ?? '')))
        })

        const customerNameById = new Map<string, string>()
        customers.forEach((customer) => {
            customerNameById.set(String(customer.id ?? ''), String(customer.name ?? 'Walk-in'))
        })

        const salesTotal = sales.reduce((sum, row) => sum + Number(row.total ?? 0), 0)
        const salesSubtotal = sales.reduce((sum, row) => sum + getSaleSubtotal(row), 0)
        const previousSalesTotal = previousSales.reduce((sum, row) => sum + Number(row.total ?? 0), 0)
        const gstTotal = sales.reduce((sum, row) => sum + Number(row.tax ?? 0), 0)
        const costBySaleId = buildCostBySaleId(sales, saleItems, productCostById)
        const totalCogs = sales.reduce((sum, row) => sum + (costBySaleId.get(String(row.id ?? '')) ?? 0), 0)
        const expenseTotal = filteredExpenses.reduce((sum, row) => sum + Number(row.amount ?? 0), 0)
        const outstandingCredit = customers.reduce((sum, row) => sum + Number(row.credit_balance ?? 0), 0)
        const lowStockAlerts = products.filter((product) => {
            if (Number(product.stock ?? 0) >= 10) return false
            if (!selectedBranchId) return true
            return String(product.branch_id ?? '') === selectedBranchId
        }).length

        const summary: Summary = {
            revenue: Math.round(salesTotal),
            orders: sales.length,
            gst: Math.round(gstTotal),
            profit: Math.round(salesSubtotal - totalCogs - expenseTotal),
            outstandingCredit: Math.round(outstandingCredit),
            lowStockAlerts,
        }
        const summaryDeltas: SummaryDeltas = {
            revenuePct: calculatePctDelta(salesTotal, previousSalesTotal),
            ordersPct: calculatePctDelta(sales.length, previousSales.length),
            outstandingCreditPct: 0,
            lowStockAlertsPct: 0,
        }

        const revenueByHour = buildRevenueByHour(sales)
        const paymentMix = buildPaymentMix(filteredPayments, sales)
        const topCategories = buildTopCategories(saleItems, productCategoryById)
        const branchPerformance = buildBranchPerformance(branches, users, sales, filteredExpenses, costBySaleId, selectedBranchId)
        const staffPerformance = buildStaffPerformance(sales)
        const recentTransactions = sales.slice(0, 8).map((row) => ({
            id: `#TRX-${String(row.id ?? '').slice(0, 6).toUpperCase()}`,
            customer: customerNameById.get(String(row.customer_id ?? '')) ?? 'Walk-in',
            date: new Date(String(row.created_at ?? new Date().toISOString())).toLocaleDateString('en-US', {
                month: 'short',
                day: '2-digit',
                year: 'numeric',
            }),
            amount: Number(row.total ?? 0),
            status: row.payment_mode ? 'Paid' : 'Pending',
        })) satisfies RecentTransactionRow[]

        return {
            success: true,
            data: {
                summary,
                summaryDeltas,
                revenueByHour,
                paymentMix,
                topCategories,
                branchPerformance,
                staffPerformance,
                recentTransactions,
            },
        }
    } catch (error: unknown) {
        console.error('getAnalyticsSnapshot error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch analytics') }
    }
}

function getPeriodWindow(period: Period): { start: Date; end: Date; previousStart: Date; previousEnd: Date } {
    const now = new Date()
    let start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
    if (period === 'Week') {
        start = new Date(now)
        start.setDate(now.getDate() - 6)
        start.setHours(0, 0, 0, 0)
    } else if (period === 'Month') {
        start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0)
    }
    const end = now
    const periodMs = Math.max(1, end.getTime() - start.getTime())
    const previousEnd = new Date(start.getTime())
    const previousStart = new Date(start.getTime() - periodMs)
    return { start, end, previousStart, previousEnd }
}

function buildRevenueByHour(sales: Array<Record<string, unknown>>): RevenuePoint[] {
    const bucketTotals = new Map<string, number>()
    HOUR_BUCKETS.forEach((bucket) => bucketTotals.set(bucket.label, 0))

    sales.forEach((sale) => {
        const createdAt = new Date(String(sale.created_at ?? new Date().toISOString()))
        const hour = createdAt.getHours()
        let targetLabel = HOUR_BUCKETS[0].label
        for (const bucket of HOUR_BUCKETS) {
            if (hour >= bucket.hour) targetLabel = bucket.label
        }
        bucketTotals.set(targetLabel, (bucketTotals.get(targetLabel) ?? 0) + Number(sale.total ?? 0))
    })

    return HOUR_BUCKETS.map((bucket) => ({
        time: bucket.label,
        value: Math.round(bucketTotals.get(bucket.label) ?? 0),
    }))
}

function buildPaymentMix(payments: Array<Record<string, unknown>>, sales: Array<Record<string, unknown>>): PaymentMixRow[] {
    const modeTotals = new Map<string, number>()
    payments.forEach((payment) => {
        const mode = String(payment.payment_mode ?? '').toUpperCase()
        if (!mode) return
        modeTotals.set(mode, (modeTotals.get(mode) ?? 0) + Number(payment.amount ?? 0))
    })

    if (modeTotals.size === 0) {
        sales.forEach((sale) => {
            const mode = String(sale.payment_mode ?? 'CASH').toUpperCase()
            modeTotals.set(mode, (modeTotals.get(mode) ?? 0) + Number(sale.total ?? 0))
        })
    }

    const total = Array.from(modeTotals.values()).reduce((sum, value) => sum + value, 0)
    if (total <= 0) {
        return [
            { name: 'Cash', value: 34, color: PAYMENT_COLORS.CASH },
            { name: 'UPI', value: 42, color: PAYMENT_COLORS.UPI },
            { name: 'Card', value: 19, color: PAYMENT_COLORS.CARD },
            { name: 'Credit', value: 5, color: PAYMENT_COLORS.CREDIT },
        ]
    }

    return Array.from(modeTotals.entries())
        .map(([mode, value]) => ({
            name: mode,
            value: Math.max(1, Math.round((value / total) * 100)),
            color: PAYMENT_COLORS[mode] ?? '#94a3b8',
        }))
        .sort((a, b) => b.value - a.value)
}

function buildTopCategories(saleItems: Array<Record<string, unknown>>, productCategoryById: Map<string, string>): TopCategoryRow[] {
    const totals = new Map<string, number>()
    saleItems.forEach((row) => {
        const productId = String(row.product_id ?? '')
        const category = productCategoryById.get(productId) ?? 'Others'
        const quantity = Math.max(0, Number(row.quantity ?? 0))
        const price = Math.max(0, Number(row.price ?? 0))
        const amount = quantity * price
        totals.set(category, (totals.get(category) ?? 0) + amount)
    })

    if (totals.size === 0) {
        return [
            { name: 'Electronics', value: 45, color: CATEGORY_COLORS[0] },
            { name: 'Apparel', value: 25, color: CATEGORY_COLORS[1] },
            { name: 'Home Goods', value: 15, color: CATEGORY_COLORS[2] },
            { name: 'Others', value: 15, color: CATEGORY_COLORS[3] },
        ]
    }

    const list = Array.from(totals.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
    const totalValue = list.reduce((sum, [, value]) => sum + value, 0)
    if (totalValue <= 0) {
        return [
            { name: 'Electronics', value: 45, color: CATEGORY_COLORS[0] },
            { name: 'Apparel', value: 25, color: CATEGORY_COLORS[1] },
            { name: 'Home Goods', value: 15, color: CATEGORY_COLORS[2] },
            { name: 'Others', value: 15, color: CATEGORY_COLORS[3] },
        ]
    }

    let running = 0
    const rows = list.map(([name, value], index) => {
        const pct = Math.max(1, Math.round((value / totalValue) * 100))
        running += pct
        return { name, value: pct, color: CATEGORY_COLORS[index % CATEGORY_COLORS.length] } satisfies TopCategoryRow
    })
    if (rows.length > 0 && running !== 100) {
        const adjust = 100 - running
        rows[rows.length - 1] = { ...rows[rows.length - 1], value: Math.max(1, rows[rows.length - 1].value + adjust) }
    }
    return rows
}

function buildBranchPerformance(
    branches: Array<Record<string, unknown>>,
    users: Array<Record<string, unknown>>,
    sales: Array<Record<string, unknown>>,
    expenses: Array<Record<string, unknown>>,
    costBySaleId: Map<string, number>,
    selectedBranchId: string | null
): BranchPerformanceRow[] {
    const expenseByBranch = new Map<string, number>()
    expenses.forEach((expense) => {
        const branchId = String(expense.branch_id ?? '')
        if (!branchId) return
        expenseByBranch.set(branchId, (expenseByBranch.get(branchId) ?? 0) + Number(expense.amount ?? 0))
    })

    const rows = branches
        .filter((branch) => !selectedBranchId || String(branch.id ?? '') === selectedBranchId)
        .map((branch) => {
            const branchId = String(branch.id ?? '')
            const branchSalesRows = sales.filter((sale) => String(sale.branch_id ?? '') === branchId)
            const branchSales = branchSalesRows.reduce((sum, sale) => sum + Number(sale.total ?? 0), 0)
            const branchNetSales = branchSalesRows.reduce((sum, sale) => sum + getSaleSubtotal(sale), 0)
            const branchCogs = branchSalesRows.reduce((sum, sale) => sum + (costBySaleId.get(String(sale.id ?? '')) ?? 0), 0)
            const branchExpenses = expenseByBranch.get(branchId) ?? 0
            const staff = users.filter((user) => String(user.branch_id ?? '') === branchId).length
            const margin = branchNetSales > 0 ? ((branchNetSales - branchCogs - branchExpenses) / branchNetSales) * 100 : 0
            return {
                branch: String(branch.name ?? 'Branch'),
                sales: Math.round(branchSales),
                margin: Number(margin.toFixed(1)),
                staff,
            } satisfies BranchPerformanceRow
        })
    return rows.sort((a, b) => b.sales - a.sales)
}

function buildStaffPerformance(sales: Array<Record<string, unknown>>): StaffPerformanceRow[] {
    const agg = new Map<string, { bills: number; revenue: number }>()
    sales.forEach((sale) => {
        const cashierId = String(sale.cashier_id ?? '')
        if (!cashierId) return
        const current = agg.get(cashierId) ?? { bills: 0, revenue: 0 }
        current.bills += 1
        current.revenue += Number(sale.total ?? 0)
        agg.set(cashierId, current)
    })

    const rows = Array.from(agg.entries()).map(([cashierId, values]) => ({
        name: `Staff ${cashierId.slice(0, 6)}`,
        bills: values.bills,
        revenue: Math.round(values.revenue),
        avgBill: Math.round(values.revenue / Math.max(1, values.bills)),
    }))

    if (rows.length === 0) {
        return [
            { name: 'Staff A', bills: 0, revenue: 0, avgBill: 0 },
            { name: 'Staff B', bills: 0, revenue: 0, avgBill: 0 },
        ]
    }

    return rows.sort((a, b) => b.revenue - a.revenue).slice(0, 8)
}

function getSaleSubtotal(sale: Record<string, unknown>): number {
    const subtotal = Number(sale.subtotal ?? 0)
    if (subtotal > 0) return subtotal
    return Math.max(0, Number(sale.total ?? 0) - Number(sale.tax ?? 0))
}

function calculatePctDelta(current: number, previous: number): number {
    if (!Number.isFinite(current) || !Number.isFinite(previous)) return 0
    if (Math.abs(previous) < 0.0001) {
        return current > 0 ? 100 : 0
    }
    return Number((((current - previous) / Math.abs(previous)) * 100).toFixed(1))
}

function normalizeCategory(raw: string, fallbackName: string): string {
    const value = raw.trim()
    if (value.length > 0) return value
    const name = fallbackName.toLowerCase()
    if (name.includes('milk') || name.includes('cheese') || name.includes('yogurt')) return 'Dairy & Eggs'
    if (name.includes('apple') || name.includes('vegetable') || name.includes('lemon') || name.includes('avocado')) return 'Vegetables'
    if (name.includes('coffee') || name.includes('juice') || name.includes('tea')) return 'Beverages'
    if (name.includes('bread') || name.includes('pasta') || name.includes('grocery')) return 'Grocery'
    if (name.includes('snack') || name.includes('chips')) return 'Snacks'
    return 'Others'
}

function buildCostBySaleId(
    sales: Array<Record<string, unknown>>,
    saleItems: Array<Record<string, unknown>>,
    productCostById: Map<string, number>
): Map<string, number> {
    const costBySaleId = new Map<string, number>()

    if (saleItems.length > 0) {
        saleItems.forEach((row) => {
            const saleId = String(row.sale_id ?? '')
            if (!saleId) return
            const qty = Math.max(0, Number(row.quantity ?? 0))
            const productId = String(row.product_id ?? '')
            const itemPrice = Math.max(0, Number(row.price ?? 0))
            const itemCost = Math.max(0, Number(productCostById.get(productId) ?? 0))
            const effectiveCost = itemCost > 0 ? itemCost * qty : itemPrice * qty * FALLBACK_COGS_RATIO
            costBySaleId.set(saleId, Number(((costBySaleId.get(saleId) ?? 0) + effectiveCost).toFixed(2)))
        })
    }

    sales.forEach((sale) => {
        const saleId = String(sale.id ?? '')
        if (!saleId || costBySaleId.has(saleId)) return
        costBySaleId.set(saleId, Number((getSaleSubtotal(sale) * FALLBACK_COGS_RATIO).toFixed(2)))
    })

    return costBySaleId
}

async function getOptionalRows(
    queryPromise: PromiseLike<{ data: unknown[] | null; error: { code?: string } | null }>
): Promise<Array<Record<string, unknown>>> {
    const { data, error } = await queryPromise
    if (error) {
        if (isMissingRelationError(error)) return []
        throw error
    }
    return (data ?? []) as Array<Record<string, unknown>>
}

function isMissingRelationError(error: unknown): boolean {
    const maybeCode = (error as { code?: string } | null)?.code
    return maybeCode === '42P01'
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}
