'use server'

import { revalidatePath } from 'next/cache'

import { requireAuth } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionResponse } from './branch'

type AddCustomerInput = {
    name: string
    phone?: string
    email?: string
    city?: string
    loyalty_points?: number
}

type UpdateCustomerInput = Partial<{
    name: string
    phone: string
    email: string
    city: string
    credit_balance: number
    loyalty_points: number
}>

type SettlementMode = 'Cash' | 'UPI' | 'Card'

type CustomerWorkspaceCustomer = {
    id: string
    name: string
    phone: string
    email: string
    city: string
    loyalty_points: number
    credit_balance: number
}

type CustomerPurchase = {
    id: string
    customerId: string
    date: string
    items: string
    amount: number
    status: 'Paid' | 'Credit'
}

type CustomerLoyaltyEvent = {
    id: string
    customerId: string
    label: string
    date: string
    points: number
}

type CustomerLedgerEntry = {
    id: string
    customerId: string
    type: 'DEBIT' | 'CREDIT'
    amount: number
    ref: string
    date: string
}

type CustomerWorkspacePayload = {
    customers: CustomerWorkspaceCustomer[]
    selectedCustomerId: string | null
    purchases: CustomerPurchase[]
    loyaltyEvents: CustomerLoyaltyEvent[]
    ledgerEntries: CustomerLedgerEntry[]
}

export async function getCustomers(): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data, error } = await supabase
            .from('customers')
            .select('*')
            .eq('tenant_id', session.tenantId)
            .order('created_at', { ascending: false })

        if (error) throw error
        return { success: true, data: data ?? [] }
    } catch (error: unknown) {
        console.error('getCustomers error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch customers') }
    }
}

export async function getCustomerWorkspace(customerId?: string | null, purchaseLimit = 20): Promise<ActionResponse<CustomerWorkspacePayload>> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        let customersData: unknown[] | null = null
        let customersError: { code?: string; message?: string } | null = null

        const primaryCustomersRes = await supabase
            .from('customers')
            .select('id,name,phone,email,city,loyalty_points,credit_balance,created_at')
            .eq('tenant_id', session.tenantId)
            .order('created_at', { ascending: false })

        customersData = primaryCustomersRes.data
        customersError = primaryCustomersRes.error

        if (customersError && isMissingColumnError(customersError)) {
            const fallbackCustomersRes = await supabase
                .from('customers')
                .select('id,name,phone,loyalty_points,credit_balance,created_at')
                .eq('tenant_id', session.tenantId)
                .order('created_at', { ascending: false })
            customersData = fallbackCustomersRes.data
            customersError = fallbackCustomersRes.error
        }

        if (customersError) throw customersError

        const customers = ((customersData ?? []) as Array<Record<string, unknown>>).map((row) => ({
            id: String(row.id ?? ''),
            name: String(row.name ?? 'Walk-in Customer'),
            phone: String(row.phone ?? ''),
            email: String(row.email ?? ''),
            city: String(row.city ?? 'Chennai'),
            loyalty_points: Number(row.loyalty_points ?? 0),
            credit_balance: Number(row.credit_balance ?? 0),
        })) satisfies CustomerWorkspaceCustomer[]

        const selectedCustomerId = customerId ?? customers[0]?.id ?? null
        if (!selectedCustomerId) {
            return {
                success: true,
                data: {
                    customers,
                    selectedCustomerId: null,
                    purchases: [],
                    loyaltyEvents: [],
                    ledgerEntries: [],
                },
            }
        }

        const { data: salesData, error: salesError } = await supabase
            .from('sales')
            .select('id,customer_id,total,payment_mode,created_at')
            .eq('tenant_id', session.tenantId)
            .eq('customer_id', selectedCustomerId)
            .order('created_at', { ascending: false })
            .limit(purchaseLimit)

        if (salesError) throw salesError

        const sales = (salesData ?? []) as Array<Record<string, unknown>>
        const saleIds = sales.map((row) => String(row.id ?? '')).filter((id) => id.length > 0)

        const [saleItemsRes, settlementsRes, loyaltyRes, salePaymentsRes] = await Promise.all([
            saleIds.length > 0
                ? supabase.from('sale_items').select('sale_id,product_id,quantity').in('sale_id', saleIds)
                : Promise.resolve({ data: [], error: null }),
            getOptionalRows(
                supabase
                    .from('credit_settlements')
                    .select('id,customer_id,payment_mode,amount,created_at')
                    .eq('tenant_id', session.tenantId)
                    .eq('customer_id', selectedCustomerId)
                    .order('created_at', { ascending: false })
            ),
            getOptionalRows(
                supabase
                    .from('customer_loyalty_events')
                    .select('id,customer_id,label,points,created_at')
                    .eq('tenant_id', session.tenantId)
                    .eq('customer_id', selectedCustomerId)
                    .order('created_at', { ascending: false })
                    .limit(60)
            ),
            saleIds.length > 0
                ? getOptionalRows(
                      supabase
                          .from('sale_payments')
                          .select('sale_id,payment_mode,amount')
                          .eq('tenant_id', session.tenantId)
                          .in('sale_id', saleIds)
                  )
                : Promise.resolve({ rows: [], available: false }),
        ])

        if (saleItemsRes.error) throw saleItemsRes.error
        const saleItems = (saleItemsRes.data ?? []) as Array<Record<string, unknown>>

        const productIds = Array.from(new Set(saleItems.map((row) => String(row.product_id ?? '')).filter((id) => id.length > 0)))
        const { data: productsData, error: productsError } =
            productIds.length > 0
                ? await supabase.from('products').select('id,name').eq('tenant_id', session.tenantId).in('id', productIds)
                : { data: [], error: null }
        if (productsError) throw productsError

        const productNameById = new Map<string, string>()
        ;((productsData ?? []) as Array<Record<string, unknown>>).forEach((row) => {
            productNameById.set(String(row.id ?? ''), String(row.name ?? 'Item'))
        })

        const saleItemsBySale = new Map<string, string[]>()
        saleItems.forEach((row) => {
            const saleId = String(row.sale_id ?? '')
            if (!saleId) return
            const name = productNameById.get(String(row.product_id ?? '')) ?? 'Item'
            const qty = Number(row.quantity ?? 0)
            const label = qty > 1 ? `${name} (x${qty})` : name
            const list = saleItemsBySale.get(saleId) ?? []
            list.push(label)
            saleItemsBySale.set(saleId, list)
        })

        const creditAmountBySale = new Map<string, number>()
        if (salePaymentsRes.available) {
            salePaymentsRes.rows.forEach((row) => {
                const saleId = String(row.sale_id ?? '')
                const mode = String(row.payment_mode ?? '').toUpperCase()
                if (!saleId || mode !== 'CREDIT') return
                creditAmountBySale.set(saleId, (creditAmountBySale.get(saleId) ?? 0) + Number(row.amount ?? 0))
            })
        }

        const purchases = sales.map((row) => {
            const saleId = String(row.id ?? '')
            const rowTotal = Number(row.total ?? 0)
            const fallbackCredit = String(row.payment_mode ?? '').toUpperCase() === 'CREDIT' ? rowTotal : 0
            const creditAmount = Number((creditAmountBySale.get(saleId) ?? fallbackCredit).toFixed(2))
            const items = saleItemsBySale.get(saleId) ?? []

            return {
                id: `#INV-${saleId.slice(0, 8).toUpperCase()}`,
                customerId: selectedCustomerId,
                date: formatDate(String(row.created_at ?? new Date().toISOString())),
                items: items.length > 0 ? items.slice(0, 3).join(', ') : 'POS purchase',
                amount: rowTotal,
                status: creditAmount > 0 ? 'Credit' : 'Paid',
            } satisfies CustomerPurchase
        })

        const ledgerFromSales = sales
            .map((row) => {
                const saleId = String(row.id ?? '')
                const rowTotal = Number(row.total ?? 0)
                const fallbackCredit = String(row.payment_mode ?? '').toUpperCase() === 'CREDIT' ? rowTotal : 0
                const creditAmount = Number((creditAmountBySale.get(saleId) ?? fallbackCredit).toFixed(2))
                if (creditAmount <= 0) return null
                return {
                    id: `debit-${saleId}`,
                    customerId: selectedCustomerId,
                    type: 'DEBIT',
                    amount: -Math.abs(creditAmount),
                    ref: `Inv #${saleId.slice(0, 6).toUpperCase()}`,
                    date: formatDate(String(row.created_at ?? new Date().toISOString())),
                } satisfies CustomerLedgerEntry
            })
            .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))

        const ledgerFromSettlements = settlementsRes.rows.map((row, index) => ({
            id: `credit-${String(row.id ?? index + 1)}`,
            customerId: selectedCustomerId,
            type: 'CREDIT',
            amount: Number(row.amount ?? 0),
            ref: `${formatDate(String(row.created_at ?? new Date().toISOString()))} - ${String(row.payment_mode ?? 'Cash')}`,
            date: formatDate(String(row.created_at ?? new Date().toISOString())),
        })) satisfies CustomerLedgerEntry[]

        const ledgerEntries = [...ledgerFromSettlements, ...ledgerFromSales].sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        )

        const loyaltyEvents = loyaltyRes.available
            ? loyaltyRes.rows.map((row, index) => ({
                  id: String(row.id ?? `l-${index + 1}`),
                  customerId: selectedCustomerId,
                  label: String(row.label ?? 'Loyalty update'),
                  date: formatDate(String(row.created_at ?? new Date().toISOString())),
                  points: Number(row.points ?? 0),
              }))
            : sales.slice(0, 20).map((row, index) => ({
                  id: `sale-${String(row.id ?? index + 1)}`,
                  customerId: selectedCustomerId,
                  label: 'Purchase Earned',
                  date: formatDate(String(row.created_at ?? new Date().toISOString())),
                  points: Math.floor(Number(row.total ?? 0) / 100),
              }))

        return {
            success: true,
            data: {
                customers,
                selectedCustomerId,
                purchases,
                loyaltyEvents,
                ledgerEntries,
            },
        }
    } catch (error: unknown) {
        console.error('getCustomerWorkspace error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch customer workspace') }
    }
}

export async function addCustomer(input: AddCustomerInput): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const payload = {
            tenant_id: session.tenantId,
            name: input.name,
            phone: input.phone ?? null,
            email: input.email ?? null,
            city: input.city ?? null,
            loyalty_points: Math.max(0, Number(input.loyalty_points ?? 0)),
        }

        let data: Record<string, unknown> | null = null
        let error: { code?: string; message?: string } | null = null

        const primaryInsert = await supabase
            .from('customers')
            .insert(payload)
            .select('*')
            .single()

        data = (primaryInsert.data as Record<string, unknown> | null) ?? null
        error = primaryInsert.error as { code?: string; message?: string } | null

        if (error) {
            if (isMissingColumnError(error)) {
                const fallbackInsert = await supabase
                    .from('customers')
                    .insert({
                        tenant_id: session.tenantId,
                        name: input.name,
                        phone: input.phone ?? null,
                    })
                    .select('*')
                    .single()
                data = (fallbackInsert.data as Record<string, unknown> | null) ?? null
                error = fallbackInsert.error as { code?: string; message?: string } | null
                if (error) {
                    return {
                        success: false,
                        error: 'Customer profile columns are missing. Run supabase/customer-profile-columns.sql and retry.',
                    }
                }
            } else {
                throw error
            }
        }

        revalidatePath('/customers')
        revalidatePath('/pos')
        return { success: true, data }
    } catch (error: unknown) {
        console.error('addCustomer error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to add customer') }
    }
}

export async function updateCustomer(id: string, patch: UpdateCustomerInput): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const normalizedPatch: Record<string, unknown> = { ...patch }
        if (typeof patch.name === 'string') normalizedPatch.name = patch.name.trim()
        if (typeof patch.phone === 'string') normalizedPatch.phone = patch.phone.trim()
        if (typeof patch.email === 'string') normalizedPatch.email = patch.email.trim() || null
        if (typeof patch.city === 'string') normalizedPatch.city = patch.city.trim() || null

        const { data, error } = await supabase
            .from('customers')
            .update(normalizedPatch)
            .eq('id', id)
            .eq('tenant_id', session.tenantId)
            .select('*')
            .single()

        if (error) {
            if (isMissingColumnError(error)) {
                return { success: false, error: 'Customer email/city columns are missing. Run supabase/customer-profile-columns.sql first.' }
            }
            throw error
        }

        revalidatePath('/customers')
        revalidatePath('/pos')
        return { success: true, data }
    } catch (error: unknown) {
        console.error('updateCustomer error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to update customer') }
    }
}

export async function settleCustomerCredit(customerId: string, amount: number, mode: SettlementMode = 'Cash'): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        if (amount <= 0) {
            return { success: false, error: 'Settlement amount must be greater than zero.' }
        }

        // Preferred path: use RPC that writes settlement history + balance atomically.
        const { error: rpcError } = await supabase.rpc('settle_customer_credit', {
            p_customer_id: customerId,
            p_payments: [{ mode: mode.toUpperCase(), amount }],
        })

        if (rpcError) {
            // Fallback path if RPC is not present in current environment.
            const { data: customer, error: customerError } = await supabase
                .from('customers')
                .select('id,credit_balance')
                .eq('id', customerId)
                .eq('tenant_id', session.tenantId)
                .single()

            if (customerError) throw customerError

            const currentBalance = Number(customer.credit_balance ?? 0)
            if (amount > currentBalance) {
                return { success: false, error: 'Over-settlement blocked: amount exceeds outstanding credit.' }
            }

            const { error: updateError } = await supabase
                .from('customers')
                .update({ credit_balance: currentBalance - amount })
                .eq('id', customerId)
                .eq('tenant_id', session.tenantId)
                .select('*')
                .single()

            if (updateError) throw updateError

            // Best-effort settlement history for environments that already have the table.
            await supabase.from('credit_settlements').insert({
                tenant_id: session.tenantId,
                customer_id: customerId,
                payment_mode: mode.toUpperCase(),
                amount,
            })
        }

        const { data, error } = await supabase
            .from('customers')
            .select('*')
            .eq('id', customerId)
            .eq('tenant_id', session.tenantId)
            .single()

        if (error) throw error

        revalidatePath('/customers')
        revalidatePath('/credit-settlement')
        return { success: true, data }
    } catch (error: unknown) {
        console.error('settleCustomerCredit error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to settle credit') }
    }
}

export async function getCreditSettlements(customerId?: string, limit = 50): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        let query = supabase
            .from('credit_settlements')
            .select('*')
            .eq('tenant_id', session.tenantId)
            .order('created_at', { ascending: false })
            .limit(limit)

        if (customerId) {
            query = query.eq('customer_id', customerId)
        }

        const { data, error } = await query

        if (error) throw error
        return { success: true, data: data ?? [] }
    } catch (error: unknown) {
        console.error('getCreditSettlements error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to fetch credit settlements') }
    }
}

export async function adjustCustomerPoints(customerId: string, delta: number): Promise<ActionResponse> {
    try {
        const session = await requireAuth()
        const supabase = await createClient()

        const { data: customer, error: customerError } = await supabase
            .from('customers')
            .select('id,loyalty_points')
            .eq('id', customerId)
            .eq('tenant_id', session.tenantId)
            .single()

        if (customerError) throw customerError

        const current = Number(customer.loyalty_points ?? 0)
        const next = Math.max(0, current + delta)

        const { data, error } = await supabase
            .from('customers')
            .update({ loyalty_points: next })
            .eq('id', customerId)
            .select('*')
            .single()

        if (error) throw error

        const eventInsert = await supabase.from('customer_loyalty_events').insert({
            tenant_id: session.tenantId,
            customer_id: customerId,
            label: delta >= 0 ? 'Manual Points Added' : 'Redeemed Points',
            points: delta,
        })

        if (eventInsert.error && !isMissingRelationError(eventInsert.error)) {
            throw eventInsert.error
        }

        revalidatePath('/customers')
        revalidatePath('/loyalty')
        return { success: true, data }
    } catch (error: unknown) {
        console.error('adjustCustomerPoints error:', error)
        return { success: false, error: getErrorMessage(error, 'Failed to update loyalty points') }
    }
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    return fallback
}

function isMissingRelationError(error: unknown): boolean {
    const maybeCode = (error as { code?: string } | null)?.code
    return maybeCode === '42P01'
}

function isMissingColumnError(error: unknown): boolean {
    const maybeCode = (error as { code?: string } | null)?.code
    return maybeCode === '42703'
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

function formatDate(value: string): string {
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) return new Date().toLocaleDateString('en-IN')
    return parsed.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    })
}
