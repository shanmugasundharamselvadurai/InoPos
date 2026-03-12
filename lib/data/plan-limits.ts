export type PlanId = 'starter' | 'growth' | 'pro' | 'enterprise'

export const PLAN_BRANCH_LIMITS: Record<PlanId, number> = {
    starter: 1,
    growth: 5,
    pro: 25,
    enterprise: 999,
}

// Used for seat enforcement when inviting/creating staff.
export const PLAN_STAFF_LIMITS: Record<PlanId, number> = {
    starter: 5,
    growth: 25,
    pro: 150,
    enterprise: 999,
}
