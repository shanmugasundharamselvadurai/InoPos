'use server'

import { logout } from '@/lib/auth/actions'
import { redirect } from 'next/navigation'

export async function handleLogout() {
    await logout()
    redirect('/login')
}
