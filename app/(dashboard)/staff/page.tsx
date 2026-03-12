'use client';

import { useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Clock3, Mail, Phone, Plus, Search, ShieldCheck, UserCog, Users } from 'lucide-react';

import Modal from '@/components/ui/Modal';
import { getBranches } from '@/lib/actions/branch';
import {
  assignStaffShift,
  createStaffProfile,
  getStaffDirectory,
  getStaffPermissions,
  markStaffAttendance,
  setStaffPermission,
  setStaffStatus,
  transferStaffBranch,
  updateStaffMember,
} from '@/lib/actions/staff';

type StaffRole = 'Owner' | 'Manager' | 'Cashier' | 'Inventory';
type StaffStatus = 'Active' | 'On Leave' | 'Inactive' | 'Invited';

type StaffMember = {
  id: string;
  name: string;
  role: StaffRole;
  branch: string;
  branchId: string | null;
  phone: string;
  email: string;
  status: StaffStatus;
  shift: string;
  todaySales: number;
  tickets: number;
  lastActive: string;
};

type PermissionKey = 'view' | 'create' | 'edit' | 'approve' | 'export';

type PermissionRow = {
  module: string;
  view: boolean;
  create: boolean;
  edit: boolean;
  approve: boolean;
  export: boolean;
};

const EMPTY_STAFF: StaffMember = {
  id: '',
  name: 'No Staff',
  role: 'Manager',
  branch: 'Unassigned',
  branchId: null,
  phone: '-',
  email: '-',
  status: 'Inactive',
  shift: '-',
  todaySales: 0,
  tickets: 0,
  lastActive: '-',
};

const defaultPermissions: Record<StaffRole, PermissionRow[]> = {
  Owner: [
    { module: 'Dashboard', view: true, create: true, edit: true, approve: true, export: true },
    { module: 'POS Sales', view: true, create: true, edit: true, approve: true, export: true },
    { module: 'Inventory', view: true, create: true, edit: true, approve: true, export: true },
    { module: 'Customers', view: true, create: true, edit: true, approve: true, export: true },
    { module: 'Reports', view: true, create: true, edit: true, approve: true, export: true },
    { module: 'Settings', view: true, create: true, edit: true, approve: true, export: true },
  ],
  Manager: [
    { module: 'Dashboard', view: true, create: false, edit: false, approve: false, export: true },
    { module: 'POS Sales', view: true, create: true, edit: true, approve: true, export: true },
    { module: 'Inventory', view: true, create: true, edit: true, approve: true, export: true },
    { module: 'Customers', view: true, create: true, edit: true, approve: false, export: true },
    { module: 'Reports', view: true, create: false, edit: false, approve: false, export: true },
    { module: 'Settings', view: true, create: false, edit: true, approve: false, export: false },
  ],
  Cashier: [
    { module: 'Dashboard', view: true, create: false, edit: false, approve: false, export: false },
    { module: 'POS Sales', view: true, create: true, edit: true, approve: false, export: false },
    { module: 'Inventory', view: true, create: false, edit: false, approve: false, export: false },
    { module: 'Customers', view: true, create: true, edit: false, approve: false, export: false },
    { module: 'Reports', view: false, create: false, edit: false, approve: false, export: false },
    { module: 'Settings', view: false, create: false, edit: false, approve: false, export: false },
  ],
  Inventory: [
    { module: 'Dashboard', view: true, create: false, edit: false, approve: false, export: false },
    { module: 'POS Sales', view: true, create: false, edit: false, approve: false, export: false },
    { module: 'Inventory', view: true, create: true, edit: true, approve: true, export: true },
    { module: 'Customers', view: false, create: false, edit: false, approve: false, export: false },
    { module: 'Reports', view: true, create: false, edit: false, approve: false, export: true },
    { module: 'Settings', view: false, create: false, edit: false, approve: false, export: false },
  ],
};

function money(value: number) {
  return `₹${value.toLocaleString('en-IN')}`;
}

function statusTone(status: StaffStatus) {
  if (status === 'Active') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  if (status === 'On Leave') return 'bg-amber-100 text-amber-700 border-amber-200';
  if (status === 'Invited') return 'bg-blue-100 text-blue-700 border-blue-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [permissions, setPermissions] = useState<Record<StaffRole, PermissionRow[]>>(defaultPermissions);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | StaffRole>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | StaffStatus>('All');
  const [selectedId, setSelectedId] = useState('');
  const [selectedRole, setSelectedRole] = useState<StaffRole>('Manager');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [permissionsReady, setPermissionsReady] = useState(true);
  const [message, setMessage] = useState('');
  const [shiftLabel, setShiftLabel] = useState('');
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [transferBranchId, setTransferBranchId] = useState('');

  const [newStaff, setNewStaff] = useState({
    name: '',
    role: 'Cashier' as StaffRole,
    branchId: '',
    phone: '',
    email: '',
  });
  const [editStaff, setEditStaff] = useState({
    name: '',
    email: '',
    phone: '',
  });

  async function reloadStaffDirectory(preferredId?: string) {
    setLoading(true);
    const result = await getStaffDirectory();

    if (result.success && Array.isArray(result.data)) {
      const mapped = (result.data as Array<Record<string, unknown>>).map((row) => {
        const rawRole = String(row.role ?? 'Cashier');
        const role: StaffRole = rawRole === 'Owner' || rawRole === 'Manager' || rawRole === 'Inventory' ? rawRole : 'Cashier';
        const id = String(row.id ?? '');
        const rawStatus = String(row.status ?? 'Active');
        const status: StaffStatus = rawStatus === 'Invited' ? 'Invited' : rawStatus === 'On Leave' ? 'On Leave' : rawStatus === 'Inactive' ? 'Inactive' : 'Active';

        return {
          id,
          name: String(row.name ?? `Staff ${id.slice(0, 6)}`),
          role,
          branch: String(row.branch ?? 'Unassigned'),
          branchId: row.branch_id ? String(row.branch_id) : null,
          phone: String(row.phone ?? '+91 00000 00000'),
          email: String(row.email ?? `${id.slice(0, 8)}@inotech.ai`),
          status,
          shift: status === 'Invited' ? 'Invite Pending' : String(row.shift ?? '09:00 AM - 06:00 PM'),
          todaySales: Number(row.today_sales ?? 0),
          tickets: Number(row.tickets ?? 0),
          lastActive: String(row.last_active ?? 'Online'),
        } satisfies StaffMember;
      });
      setStaff(mapped);
      if (preferredId && mapped.some((member) => member.id === preferredId)) {
        setSelectedId(preferredId);
      } else {
        setSelectedId(mapped[0]?.id ?? '');
      }
      setMessage('');
    } else if (!result.success) {
      setMessage(result.error ?? 'Failed to load staff directory.');
    }

    setLoading(false);
  }

  async function reloadPermissions() {
    const result = await getStaffPermissions();
    if (!result.success || !result.data) {
      setMessage(result.error ?? 'Failed to load RBAC permissions.');
      return;
    }

    const payload = result.data as { permissions?: Record<StaffRole, PermissionRow[]>; backendReady?: boolean };
    const next = payload.permissions;
    if (next?.Owner && next?.Manager && next?.Cashier && next?.Inventory) {
      setPermissions(next);
    }
    setPermissionsReady(Boolean(payload.backendReady ?? true));
    if (payload.backendReady === false) {
      setMessage('RBAC table missing. Run supabase/staff-rbac.sql for persisted permission matrix.');
    }
  }

  async function reloadBranches() {
    const result = await getBranches();
    if (!result.success || !Array.isArray(result.data)) {
      return;
    }
    const rows = (result.data as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id ?? ''),
      name: String(row.name ?? 'Branch'),
    }));
    const safeRows = rows.filter((row) => row.id);
    setBranches(safeRows);
    setNewStaff((prev) => (prev.branchId ? prev : { ...prev, branchId: safeRows[0]?.id ?? '' }));
  }

  useEffect(() => {
    let cancelled = false;

    async function loadScreen() {
      await reloadStaffDirectory();
      if (cancelled) return;
      await reloadPermissions();
      if (cancelled) return;
      await reloadBranches();
    }

    void loadScreen();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredStaff = useMemo(() => {
    const q = query.trim().toLowerCase();
    return staff.filter((member) => {
      const matchText =
        q.length === 0 ||
        member.name.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q) ||
        member.phone.includes(q) ||
        member.branch.toLowerCase().includes(q);
      const matchRole = roleFilter === 'All' || member.role === roleFilter;
      const matchStatus = statusFilter === 'All' || member.status === statusFilter;
      return matchText && matchRole && matchStatus;
    });
  }, [staff, query, roleFilter, statusFilter]);

  const selectedStaff = useMemo(() => staff.find((member) => member.id === selectedId) ?? staff[0] ?? EMPTY_STAFF, [staff, selectedId]);
  const selectedStaffUpdatable = Boolean(selectedStaff.id) && selectedStaff.status !== 'Invited';

  const totalStaff = staff.length;
  const activeStaff = staff.filter((member) => member.status === 'Active').length;
  const onShift = staff.filter((member) => member.status === 'Active' && member.role !== 'Owner').length;
  const avgCashierSales = Math.round(
    staff.filter((member) => member.role === 'Cashier' && member.status === 'Active').reduce((sum, member) => sum + member.todaySales, 0) /
      Math.max(1, staff.filter((member) => member.role === 'Cashier' && member.status === 'Active').length)
  );

  async function addStaff() {
    if (!newStaff.name.trim() || !newStaff.email.trim()) {
      setMessage('Name and email are required.');
      return;
    }
    setSaving(true);
    const result = await createStaffProfile({
      name: newStaff.name,
      role: newStaff.role,
      branchId: newStaff.branchId || null,
      phone: newStaff.phone,
      email: newStaff.email,
    });
    setSaving(false);

    if (!result.success) {
      setMessage(result.error ?? 'Failed to create staff invite.');
      return;
    }

    const payload = (result.data ?? {}) as Record<string, unknown>;
    const authInviteSent = Boolean(payload.authInviteSent ?? false);
    setMessage(authInviteSent ? `Auth invite email sent to ${newStaff.email}.` : `Invite saved for ${newStaff.email}.`);
    await reloadStaffDirectory();
    setNewStaff({
      name: '',
      role: 'Cashier',
      branchId: branches[0]?.id ?? '',
      phone: '',
      email: '',
    });
    setShowAddModal(false);
  }

  async function updatePermission(role: StaffRole, rowIndex: number, key: PermissionKey) {
    const row = permissions[role][rowIndex];
    if (!row) return;
    const nextValue = !row[key];

    setPermissions((prev) => ({
      ...prev,
      [role]: prev[role].map((entry, index) => (index === rowIndex ? { ...entry, [key]: nextValue } : entry)),
    }));

    const result = await setStaffPermission(role, row.module, key, nextValue);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to update permission.');
      await reloadPermissions();
    }
  }

  async function toggleStatus(memberId: string) {
    const member = staff.find((entry) => entry.id === memberId);
    if (!member || member.status === 'Invited') return;

    const nextStatus: 'Active' | 'Inactive' = member.status === 'Active' ? 'Inactive' : 'Active';
    setSaving(true);
    const result = await setStaffStatus(memberId, nextStatus);
    setSaving(false);

    if (!result.success) {
      setMessage(result.error ?? 'Failed to update staff status.');
      return;
    }

    await reloadStaffDirectory(memberId);
  }

  async function saveShiftAssignment() {
    if (!selectedStaff.id || !selectedStaffUpdatable) return;
    if (!shiftLabel.trim()) {
      setMessage('Shift label is required.');
      return;
    }

    setSaving(true);
    const result = await assignStaffShift(selectedStaff.id, shiftLabel.trim());
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to assign shift.');
      return;
    }
    await reloadStaffDirectory(selectedStaff.id);
    setShowShiftModal(false);
    setShiftLabel('');
    setMessage('Shift assigned successfully.');
  }

  async function runMarkAttendance() {
    if (!selectedStaff.id || !selectedStaffUpdatable) return;
    setSaving(true);
    const result = await markStaffAttendance(selectedStaff.id);
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to mark attendance.');
      return;
    }
    await reloadStaffDirectory(selectedStaff.id);
    setMessage('Attendance marked.');
  }

  async function runTransferBranch() {
    if (!selectedStaff.id || !selectedStaffUpdatable) return;
    setSaving(true);
    const result = await transferStaffBranch(selectedStaff.id, transferBranchId || null);
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to transfer branch.');
      return;
    }
    await reloadStaffDirectory(selectedStaff.id);
    setShowTransferModal(false);
    setMessage('Staff transferred successfully.');
  }

  function openEditStaffProfile() {
    if (!selectedStaff.id || !selectedStaffUpdatable) return;
    setEditStaff({
      name: selectedStaff.name,
      email: selectedStaff.email === '-' ? '' : selectedStaff.email,
      phone: selectedStaff.phone === '-' ? '' : selectedStaff.phone,
    });
    setShowEditModal(true);
  }

  async function saveStaffProfile() {
    if (!selectedStaff.id || !selectedStaffUpdatable) return;
    if (!editStaff.name.trim() || !editStaff.email.trim()) {
      setMessage('Staff name and email are required.');
      return;
    }

    setSaving(true);
    const result = await updateStaffMember(selectedStaff.id, {
      full_name: editStaff.name.trim(),
      email: editStaff.email.trim(),
      phone: editStaff.phone.trim(),
    });
    setSaving(false);

    if (!result.success) {
      setMessage(result.error ?? 'Failed to update staff profile.');
      return;
    }

    await reloadStaffDirectory(selectedStaff.id);
    setShowEditModal(false);
    setMessage('Staff profile updated successfully.');
  }

  return (
    <div className="space-y-5">
      <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Staff &amp; RBAC</h1>
            <p className="mt-2 text-sm text-slate-500">Manage team directory, shifts, role permissions, and access control matrix.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f45ff] px-4 text-sm font-semibold text-white shadow-[0_10px_20px_rgba(47,69,255,0.28)]"
          >
            <Plus size={15} /> Add Staff
          </button>
        </div>
      </section>
      {loading ? <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600">Loading staff...</div> : null}
      {message ? <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700">{message}</div> : null}

      <section className="grid gap-4 md:grid-cols-4">
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Total Staff</p>
          <p className="mt-2 text-5xl leading-none font-black text-slate-900">{totalStaff}</p>
        </article>
        <article className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">Active Now</p>
          <p className="mt-2 text-5xl leading-none font-black text-emerald-700">{activeStaff}</p>
        </article>
        <article className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">On Shift</p>
          <p className="mt-2 text-5xl leading-none font-black text-blue-700">{onShift}</p>
        </article>
        <article className="rounded-2xl border border-violet-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-violet-700">Avg Cashier Sales</p>
          <p className="mt-2 text-5xl leading-none font-black text-violet-700">{money(avgCashierSales)}</p>
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.6fr_0.9fr]">
        <article className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Staff Directory</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3">
                <Search size={15} className="text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search staff..."
                  className="w-[170px] bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'All' | StaffRole)}
                className="h-10 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3 text-sm font-medium text-slate-600 outline-none"
              >
                <option>All</option>
                <option>Owner</option>
                <option>Manager</option>
                <option>Cashier</option>
                <option>Inventory</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'All' | StaffStatus)}
                className="h-10 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3 text-sm font-medium text-slate-600 outline-none"
              >
                <option>All</option>
                <option>Active</option>
                <option>On Leave</option>
                <option>Inactive</option>
                <option>Invited</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-[#f8fafe]">
                <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Shift</th>
                  <th className="px-4 py-3">Today Sales</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredStaff.map((member) => (
                  <tr
                    key={member.id}
                    className={`border-t border-slate-100 ${member.id === selectedStaff.id ? 'bg-[#f1f4ff]' : ''}`}
                    onClick={() => setSelectedId(member.id)}
                  >
                    <td className="px-4 py-3">
                      <p className="text-sm font-semibold text-slate-800">{member.name}</p>
                      <p className="text-xs text-slate-500">{member.email}</p>
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-700">{member.role}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{member.branch}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{member.shift}</td>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">{money(member.todaySales)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusTone(member.status)}`}>{member.status}</span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleStatus(member.id);
                        }}
                        disabled={member.status === 'Invited'}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {member.status === 'Invited' ? 'Invited' : member.status === 'Active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredStaff.length === 0 ? (
                  <tr className="border-t border-slate-100">
                    <td colSpan={7} className="px-4 py-6 text-center text-sm font-medium text-slate-500">
                      No staff records found.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </article>

        <aside className="space-y-4">
          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Staff Profile</h3>
            <div className="mt-4 flex items-start gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e9eeff] text-sm font-bold text-[#2f45ff]">
                {selectedStaff.name
                  .split(' ')
                  .map((part) => part[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div>
                <p className="text-lg font-bold text-slate-900">{selectedStaff.name}</p>
                <p className="text-sm text-slate-500">{selectedStaff.role}</p>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <p className="flex items-center gap-2 text-sm text-slate-600">
                <Phone size={14} className="text-slate-400" />
                {selectedStaff.phone}
              </p>
              <p className="flex items-center gap-2 text-sm text-slate-600">
                <Mail size={14} className="text-slate-400" />
                {selectedStaff.email}
              </p>
              <p className="flex items-center gap-2 text-sm text-slate-600">
                <Clock3 size={14} className="text-slate-400" />
                {selectedStaff.shift}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Tickets</p>
                <p className="text-lg font-bold text-slate-800">{selectedStaff.tickets}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Last Active</p>
                <p className="text-lg font-bold text-slate-800">{selectedStaff.lastActive}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={openEditStaffProfile}
              disabled={!selectedStaffUpdatable}
              className="mt-3 inline-flex h-10 w-full items-center justify-center rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Edit Profile
            </button>
          </article>

          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Quick Controls</h3>
            <div className="mt-3 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShiftLabel(selectedStaff.shift === 'Invite Pending' ? '' : selectedStaff.shift);
                  setShowShiftModal(true);
                }}
                disabled={!selectedStaffUpdatable}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <UserCog size={14} /> Assign Shift
              </button>
              <button
                type="button"
                onClick={() => void runMarkAttendance()}
                disabled={!selectedStaffUpdatable || saving}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <BadgeCheck size={14} /> Mark Attendance
              </button>
              <button
                type="button"
                onClick={() => {
                  setTransferBranchId(selectedStaff.branchId ?? '');
                  setShowTransferModal(true);
                }}
                disabled={!selectedStaffUpdatable}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Users size={14} /> Transfer Branch
              </button>
            </div>
            <p className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
              <ShieldCheck size={13} /> Actions are RLS policy enforced
            </p>
          </article>
        </aside>
      </section>

      <section className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">RBAC Permission Matrix</h2>
          <div className="grid grid-cols-4 gap-2 rounded-xl border border-slate-200 bg-[#f7f9fd] p-1">
            {(['Owner', 'Manager', 'Cashier', 'Inventory'] as const).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setSelectedRole(role)}
                className={`h-9 rounded-lg px-3 text-xs font-semibold ${selectedRole === role ? 'bg-[#2f45ff] text-white' : 'text-slate-600'}`}
              >
                {role}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-[#f8fafe]">
              <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">View</th>
                <th className="px-4 py-3">Create</th>
                <th className="px-4 py-3">Edit</th>
                <th className="px-4 py-3">Approve</th>
                <th className="px-4 py-3">Export</th>
              </tr>
            </thead>
            <tbody>
              {permissions[selectedRole].map((row, rowIndex) => (
                <tr key={`${selectedRole}-${row.module}`} className="border-t border-slate-100">
                  <td className="px-4 py-3 text-sm font-semibold text-slate-800">{row.module}</td>
                  {(['view', 'create', 'edit', 'approve', 'export'] as const).map((key) => (
                    <td key={key} className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void updatePermission(selectedRole, rowIndex, key)}
                        disabled={!permissionsReady}
                        className={`h-7 w-12 rounded-full border p-1 transition ${
                          row[key] ? 'border-[#2f45ff] bg-[#2f45ff]' : 'border-slate-300 bg-slate-200'
                        } disabled:cursor-not-allowed disabled:opacity-45`}
                      >
                        <span className={`block h-5 w-5 rounded-full bg-white transition ${row[key] ? 'translate-x-5' : 'translate-x-0'}`} />
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal isOpen={showAddModal} onClose={() => setShowAddModal(false)} title="Add Staff Member" maxWidth="max-w-lg">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Full Name</span>
            <input
              value={newStaff.name}
              onChange={(e) => setNewStaff((prev) => ({ ...prev, name: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Role</span>
            <select
              value={newStaff.role}
              onChange={(e) => setNewStaff((prev) => ({ ...prev, role: e.target.value as StaffRole }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            >
              <option>Owner</option>
              <option>Manager</option>
              <option>Cashier</option>
              <option>Inventory</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Branch</span>
            <select
              value={newStaff.branchId}
              onChange={(e) => setNewStaff((prev) => ({ ...prev, branchId: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            >
              <option value="">Unassigned</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Phone</span>
            <input
              value={newStaff.phone}
              onChange={(e) => setNewStaff((prev) => ({ ...prev, phone: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Email *</span>
            <input
              value={newStaff.email}
              onChange={(e) => setNewStaff((prev) => ({ ...prev, email: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={addStaff}
          disabled={saving}
          className="mt-3 h-11 w-full rounded-xl bg-[#2f45ff] text-sm font-semibold text-white shadow-[0_10px_20px_rgba(47,69,255,0.28)] disabled:opacity-50"
        >
          {saving ? 'Sending Invite...' : 'Create Staff Profile'}
        </button>
      </Modal>

      <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title="Edit Staff Profile" maxWidth="max-w-md">
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Name</span>
            <input
              value={editStaff.name}
              onChange={(e) => setEditStaff((prev) => ({ ...prev, name: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Email</span>
            <input
              value={editStaff.email}
              onChange={(e) => setEditStaff((prev) => ({ ...prev, email: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Phone</span>
            <input
              value={editStaff.phone}
              onChange={(e) => setEditStaff((prev) => ({ ...prev, phone: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <button
            type="button"
            onClick={() => void saveStaffProfile()}
            disabled={saving}
            className="h-11 w-full rounded-xl bg-[#2f45ff] text-sm font-semibold text-white disabled:opacity-50"
          >
            Save Profile
          </button>
        </div>
      </Modal>

      <Modal isOpen={showShiftModal} onClose={() => setShowShiftModal(false)} title="Assign Shift" maxWidth="max-w-md">
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Staff: <span className="font-semibold text-slate-800">{selectedStaff.name}</span>
          </p>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Shift Label</span>
            <input
              value={shiftLabel}
              onChange={(e) => setShiftLabel(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
              placeholder="09:00 AM - 06:00 PM"
            />
          </label>
          <button
            type="button"
            onClick={() => void saveShiftAssignment()}
            disabled={saving}
            className="h-11 w-full rounded-xl bg-[#2f45ff] text-sm font-semibold text-white disabled:opacity-50"
          >
            Save Shift
          </button>
        </div>
      </Modal>

      <Modal isOpen={showTransferModal} onClose={() => setShowTransferModal(false)} title="Transfer Branch" maxWidth="max-w-md">
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Staff: <span className="font-semibold text-slate-800">{selectedStaff.name}</span>
          </p>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Branch</span>
            <select
              value={transferBranchId}
              onChange={(e) => setTransferBranchId(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            >
              <option value="">Unassigned</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void runTransferBranch()}
            disabled={saving}
            className="h-11 w-full rounded-xl bg-[#2f45ff] text-sm font-semibold text-white disabled:opacity-50"
          >
            Transfer Staff
          </button>
        </div>
      </Modal>
    </div>
  );
}
