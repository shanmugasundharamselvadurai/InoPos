export interface Database {
    public: {
        Tables: {
            tenants: {
                Row: {
                    id: string
                    name: string
                    plan: string
                    created_at: string
                }
                Insert: {
                    id?: string
                    name: string
                    plan?: string
                    created_at?: string
                }
                Update: {
                    id?: string
                    name?: string
                    plan?: string
                    created_at?: string
                }
            }
            users: {
                Row: {
                    id: string
                    tenant_id: string
                    role: 'owner' | 'manager' | 'cashier'
                    branch_id: string | null
                    created_at: string
                }
                Insert: {
                    id: string
                    tenant_id: string
                    role: 'owner' | 'manager' | 'cashier'
                    branch_id?: string | null
                    created_at?: string
                }
                Update: {
                    id?: string
                    tenant_id?: string
                    role?: 'owner' | 'manager' | 'cashier'
                    branch_id?: string | null
                    created_at?: string
                }
            }
            branches: {
                Row: {
                    id: string
                    tenant_id: string
                    name: string
                    address: string | null
                    created_at: string
                }
                Insert: {
                    id?: string
                    tenant_id: string
                    name: string
                    address?: string | null
                    created_at?: string
                }
                Update: {
                    id?: string
                    tenant_id?: string
                    name?: string
                    address?: string | null
                    created_at?: string
                }
            }
            products: {
                Row: {
                    id: string
                    tenant_id: string
                    branch_id: string | null
                    name: string
                    sku: string | null
                    price: number
                    cost_price: number | null
                    stock: number
                    tax_rate: number
                    created_at: string
                }
                Insert: {
                    id?: string
                    tenant_id: string
                    branch_id?: string | null
                    name: string
                    sku?: string | null
                    price: number
                    cost_price?: number | null
                    stock?: number
                    tax_rate?: number
                    created_at?: string
                }
                Update: {
                    id?: string
                    tenant_id?: string
                    branch_id?: string | null
                    name?: string
                    sku?: string | null
                    price?: number
                    cost_price?: number | null
                    stock?: number
                    tax_rate?: number
                    created_at?: string
                }
            }
            customers: {
                Row: {
                    id: string
                    tenant_id: string
                    name: string | null
                    phone: string | null
                    loyalty_points: number
                    credit_balance: number
                    created_at: string
                }
                Insert: {
                    id?: string
                    tenant_id: string
                    name?: string | null
                    phone?: string | null
                    loyalty_points?: number
                    credit_balance?: number
                    created_at?: string
                }
                Update: {
                    id?: string
                    tenant_id?: string
                    name?: string | null
                    phone?: string | null
                    loyalty_points?: number
                    credit_balance?: number
                    created_at?: string
                }
            }
            sales: {
                Row: {
                    id: string
                    tenant_id: string
                    branch_id: string | null
                    cashier_id: string | null
                    customer_id: string | null
                    subtotal: number
                    tax: number
                    total: number
                    payment_mode: string | null
                    created_at: string
                }
                Insert: {
                    id?: string
                    tenant_id: string
                    branch_id?: string | null
                    cashier_id?: string | null
                    customer_id?: string | null
                    subtotal: number
                    tax: number
                    total: number
                    payment_mode?: string | null
                    created_at?: string
                }
                Update: {
                    id?: string
                    tenant_id?: string
                    branch_id?: string | null
                    cashier_id?: string | null
                    customer_id?: string | null
                    subtotal?: number
                    tax?: number
                    total?: number
                    payment_mode?: string | null
                    created_at?: string
                }
            }
            sale_items: {
                Row: {
                    id: string
                    sale_id: string
                    product_id: string | null
                    quantity: number
                    price: number
                    total: number
                }
                Insert: {
                    id?: string
                    sale_id: string
                    product_id?: string | null
                    quantity: number
                    price: number
                    total: number
                }
                Update: {
                    id?: string
                    sale_id?: string
                    product_id?: string | null
                    quantity?: number
                    price?: number
                    total?: number
                }
            }
            shifts: {
                Row: {
                    id: string
                    tenant_id: string
                    branch_id: string | null
                    cashier_id: string | null
                    opening_cash: number
                    closing_cash: number | null
                    status: 'open' | 'closed'
                    opened_at: string
                    closed_at: string | null
                }
                Insert: {
                    id?: string
                    tenant_id: string
                    branch_id?: string | null
                    cashier_id?: string | null
                    opening_cash: number
                    closing_cash?: number | null
                    status: 'open' | 'closed'
                    opened_at?: string
                    closed_at?: string | null
                }
                Update: {
                    id?: string
                    tenant_id?: string
                    branch_id?: string | null
                    cashier_id?: string | null
                    opening_cash?: number
                    closing_cash?: number | null
                    status?: 'open' | 'closed'
                    opened_at?: string
                    closed_at?: string | null
                }
            }
            expenses: {
                Row: {
                    id: string
                    tenant_id: string
                    branch_id: string | null
                    title: string
                    amount: number
                    created_at: string
                }
                Insert: {
                    id?: string
                    tenant_id: string
                    branch_id?: string | null
                    title: string
                    amount: number
                    created_at?: string
                }
                Update: {
                    id?: string
                    tenant_id?: string
                    branch_id?: string | null
                    title?: string
                    amount?: number
                    created_at?: string
                }
            }
            subscriptions: {
                Row: {
                    id: string
                    tenant_id: string
                    plan: string | null
                    status: string | null
                    expires_at: string | null
                    created_at: string
                }
                Insert: {
                    id?: string
                    tenant_id: string
                    plan?: string | null
                    status?: string | null
                    expires_at?: string | null
                    created_at?: string
                }
                Update: {
                    id?: string
                    tenant_id?: string
                    plan?: string | null
                    status?: string | null
                    expires_at?: string | null
                    created_at?: string
                }
            }
            sale_payments: {
                Row: {
                    id: string
                    tenant_id: string
                    sale_id: string | null
                    payment_mode: string
                    amount: number
                    created_at: string
                }
                Insert: {
                    id?: string
                    tenant_id: string
                    sale_id?: string | null
                    payment_mode: string
                    amount: number
                    created_at?: string
                }
                Update: {
                    id?: string
                    tenant_id?: string
                    sale_id?: string | null
                    payment_mode?: string
                    amount?: number
                    created_at?: string
                }
            }
        }
    }
}
