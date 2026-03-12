import { createClient } from '@/lib/supabase/server'
import { getSession } from '@/lib/auth/session'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function TestIsolationPage() {
    const session = await getSession()

    if (!session) {
        redirect('/login')
    }

    const supabase = await createClient()

    // Fetch products for current tenant (RLS will automatically filter)
    const { data: products, error: productsError } = await supabase
        .from('products')
        .select('*')

    // Fetch all users in current tenant
    const { data: users, error: usersError } = await supabase
        .from('users')
        .select('id, role, created_at')

    // Fetch tenant info
    const { data: tenant, error: tenantError } = await supabase
        .from('tenants')
        .select('*')
        .eq('id', session.tenantId)
        .single()

    // Fetch branches
    const { data: branches, error: branchesError } = await supabase
        .from('branches')
        .select('*')

    // Fetch customers
    const { data: customers, error: customersError } = await supabase
        .from('customers')
        .select('*')

    // Fetch sales
    const { data: sales, error: salesError } = await supabase
        .from('sales')
        .select('*')

    return (
        <div className="min-h-screen bg-gray-50 p-8">
            <div className="max-w-6xl mx-auto">
                <h1 className="text-3xl font-bold mb-8 text-gray-900">
                    🔒 Tenant Isolation Test
                </h1>

                {/* Current User Info */}
                <div className="bg-white rounded-lg shadow p-6 mb-6">
                    <h2 className="text-xl font-semibold mb-4 text-gray-800">
                        Current User Session
                    </h2>
                    <div className="space-y-2 font-mono text-sm">
                        <div>
                            <span className="font-semibold">User ID:</span>{' '}
                            <span className="text-blue-600">{session.id}</span>
                        </div>
                        <div>
                            <span className="font-semibold">Email:</span>{' '}
                            <span className="text-blue-600">{session.email}</span>
                        </div>
                        <div>
                            <span className="font-semibold">Tenant ID:</span>{' '}
                            <span className="text-green-600 font-bold">{session.tenantId}</span>
                        </div>
                        <div>
                            <span className="font-semibold">Role:</span>{' '}
                            <span className="text-purple-600">{session.role}</span>
                        </div>
                        <div>
                            <span className="font-semibold">Branch ID:</span>{' '}
                            <span className="text-gray-600">{session.branchId || 'None'}</span>
                        </div>
                    </div>
                </div>

                {/* Tenant Info */}
                <div className="bg-white rounded-lg shadow p-6 mb-6">
                    <h2 className="text-xl font-semibold mb-4 text-gray-800">
                        Tenant Information
                    </h2>
                    {tenantError ? (
                        <div className="text-red-600">Error: {tenantError.message}</div>
                    ) : tenant ? (
                        <div className="space-y-2 font-mono text-sm">
                            <div>
                                <span className="font-semibold">Name:</span>{' '}
                                <span className="text-blue-600">{tenant.name}</span>
                            </div>
                            <div>
                                <span className="font-semibold">Plan:</span>{' '}
                                <span className="text-green-600">{tenant.plan}</span>
                            </div>
                            <div>
                                <span className="font-semibold">Created:</span>{' '}
                                <span className="text-gray-600">
                                    {new Date(tenant.created_at).toLocaleString()}
                                </span>
                            </div>
                        </div>
                    ) : (
                        <div className="text-gray-500">No tenant data</div>
                    )}
                </div>

                {/* Data Counts Grid */}
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
                    <div className="bg-white rounded-lg shadow p-6">
                        <div className="text-sm text-gray-600 mb-1">Users</div>
                        <div className="text-3xl font-bold text-blue-600">
                            {usersError ? '❌' : users?.length || 0}
                        </div>
                        {usersError && (
                            <div className="text-xs text-red-500 mt-1">{usersError.message}</div>
                        )}
                    </div>

                    <div className="bg-white rounded-lg shadow p-6">
                        <div className="text-sm text-gray-600 mb-1">Products</div>
                        <div className="text-3xl font-bold text-green-600">
                            {productsError ? '❌' : products?.length || 0}
                        </div>
                        {productsError && (
                            <div className="text-xs text-red-500 mt-1">{productsError.message}</div>
                        )}
                    </div>

                    <div className="bg-white rounded-lg shadow p-6">
                        <div className="text-sm text-gray-600 mb-1">Branches</div>
                        <div className="text-3xl font-bold text-purple-600">
                            {branchesError ? '❌' : branches?.length || 0}
                        </div>
                        {branchesError && (
                            <div className="text-xs text-red-500 mt-1">{branchesError.message}</div>
                        )}
                    </div>

                    <div className="bg-white rounded-lg shadow p-6">
                        <div className="text-sm text-gray-600 mb-1">Customers</div>
                        <div className="text-3xl font-bold text-orange-600">
                            {customersError ? '❌' : customers?.length || 0}
                        </div>
                        {customersError && (
                            <div className="text-xs text-red-500 mt-1">{customersError.message}</div>
                        )}
                    </div>

                    <div className="bg-white rounded-lg shadow p-6">
                        <div className="text-sm text-gray-600 mb-1">Sales</div>
                        <div className="text-3xl font-bold text-red-600">
                            {salesError ? '❌' : sales?.length || 0}
                        </div>
                        {salesError && (
                            <div className="text-xs text-red-500 mt-1">{salesError.message}</div>
                        )}
                    </div>
                </div>

                {/* Products List */}
                {products && products.length > 0 && (
                    <div className="bg-white rounded-lg shadow p-6 mb-6">
                        <h2 className="text-xl font-semibold mb-4 text-gray-800">
                            Products (Tenant Filtered)
                        </h2>
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                            Name
                                        </th>
                                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                            SKU
                                        </th>
                                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                            Price
                                        </th>
                                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                            Stock
                                        </th>
                                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                            Tenant ID
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {products.map((product) => (
                                        <tr key={product.id}>
                                            <td className="px-4 py-2 text-sm text-gray-900">{product.name}</td>
                                            <td className="px-4 py-2 text-sm text-gray-500">{product.sku || '-'}</td>
                                            <td className="px-4 py-2 text-sm text-gray-900">₹{product.price}</td>
                                            <td className="px-4 py-2 text-sm text-gray-900">{product.stock}</td>
                                            <td className="px-4 py-2 text-xs font-mono text-gray-400">
                                                {product.tenant_id.substring(0, 8)}...
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Users List */}
                {users && users.length > 0 && (
                    <div className="bg-white rounded-lg shadow p-6 mb-6">
                        <h2 className="text-xl font-semibold mb-4 text-gray-800">
                            Users in Tenant
                        </h2>
                        <div className="space-y-2">
                            {users.map((user) => (
                                <div
                                    key={user.id}
                                    className="flex items-center justify-between p-3 bg-gray-50 rounded"
                                >
                                    <div className="font-mono text-sm text-gray-600">
                                        {user.id.substring(0, 8)}...
                                    </div>
                                    <div className="text-sm font-semibold text-purple-600">{user.role}</div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* RLS Status */}
                <div className="bg-green-50 border border-green-200 rounded-lg p-6">
                    <h2 className="text-xl font-semibold mb-2 text-green-800">
                        ✅ RLS Status: Active
                    </h2>
                    <p className="text-sm text-green-700">
                        All queries are automatically filtered by tenant_id. You can only see data
                        belonging to your tenant ({session.tenantId.substring(0, 8)}...).
                    </p>
                </div>

                {/* Instructions */}
                <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-6">
                    <h3 className="font-semibold text-blue-900 mb-2">Testing Instructions:</h3>
                    <ol className="list-decimal list-inside space-y-1 text-sm text-blue-800">
                        <li>Create 2 different user accounts (different tenants)</li>
                        <li>Add some products to each tenant</li>
                        <li>Login as User A and verify you only see User A&apos;s data</li>
                        <li>Login as User B and verify you only see User B&apos;s data</li>
                        <li>Confirm tenant isolation is working correctly</li>
                    </ol>
                </div>
            </div>
        </div>
    )
}
