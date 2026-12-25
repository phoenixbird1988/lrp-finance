import React, { useEffect, useState, useCallback } from 'react';
import { FiPlus, FiEdit2, FiKey, FiPower, FiClock } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';
import { Modal, StatusBadge, LoadingSpinner } from '../../components/UI';

const PERM_LABELS = [
  ['canApproveTransactions', 'Approve Transactions'],
  ['canReverseTransactions', 'Reverse Transactions'],
  ['canCloseDay', 'Close Daily Accounts'],
  ['canReopenDay', 'Reopen Closed Days'],
  ['canViewReports', 'View Reports'],
  ['canExportReports', 'Export Reports'],
  ['canAdjustBalances', 'Adjust Balances'],
];

export default function UsersPage() {
  const { branches } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [resetModal, setResetModal] = useState({ open: false, user: null, newPassword: '' });
  const [historyModal, setHistoryModal] = useState({ open: false, user: null });

  const [form, setForm] = useState({
    name: '',
    email: '',
    mobileNumber: '',
    password: '',
    role: 'STAFF',
    assignedBranches: [],
    permissions: {},
  });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/users');
      setUsers(res.data.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load users'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      email: '',
      mobileNumber: '',
      password: '',
      role: 'STAFF',
      assignedBranches: [],
      permissions: {
        canApproveTransactions: false,
        canReverseTransactions: false,
        canCloseDay: false,
        canReopenDay: false,
        canViewReports: true,
        canExportReports: false,
        canAdjustBalances: false,
      },
    });
    setModalOpen(true);
  };

  const openEdit = (u) => {
    setEditing(u);
    setForm({
      name: u.name,
      email: u.email,
      mobileNumber: u.mobileNumber || '',
      password: '',
      role: u.role,
      assignedBranches: (u.assignedBranches || []).map((b) => b._id || b),
      permissions: { ...(u.permissions || {}) },
    });
    setModalOpen(true);
  };

  const toggleBranch = (id) => {
    setForm((prev) => ({
      ...prev,
      assignedBranches: prev.assignedBranches.includes(id)
        ? prev.assignedBranches.filter((b) => b !== id)
        : [...prev.assignedBranches, id],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/users/${editing._id}`, {
          name: form.name,
          email: form.email,
          mobileNumber: form.mobileNumber,
          role: form.role,
          assignedBranches: form.role === 'ADMIN' ? [] : form.assignedBranches,
          permissions: form.permissions,
        });
        toast.success('User updated successfully');
      } else {
        await api.post('/users', form);
        toast.success('User created successfully');
      }
      setModalOpen(false);
      loadUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save user'));
    }
  };

  const toggleStatus = async (u) => {
    const next = u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await api.patch(`/users/${u._id}/status`, { status: next });
      toast.success(`User ${next === 'ACTIVE' ? 'activated' : 'deactivated'}`);
      loadUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update status'));
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/users/${resetModal.user._id}/reset-password`, {
        newPassword: resetModal.newPassword,
      });
      toast.success('Password reset successfully');
      setResetModal({ open: false, user: null, newPassword: '' });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to reset password'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Users & Role Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Create users, assign branches, control permissions, and inspect login history
          </p>
        </div>
        <button onClick={openCreate} className="btn-primary">
          <FiPlus className="w-4 h-4" /> New User
        </button>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading users..." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left">Name & Email</th>
                  <th className="px-4 py-3 text-left">Role</th>
                  <th className="px-4 py-3 text-left">Assigned Branches</th>
                  <th className="px-4 py-3 text-left">Last Login</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-900">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                      {u.mobileNumber && <p className="text-xs text-slate-400">{u.mobileNumber}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded bg-navy-50 text-navy-800 text-xs font-semibold border border-navy-200">
                        {u.role.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {u.role === 'ADMIN'
                        ? 'All Branches'
                        : (u.assignedBranches || []).length === 0
                        ? 'None assigned'
                        : u.assignedBranches.map((b) => b.branchCode || b).join(', ')}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      <button
                        onClick={() => setHistoryModal({ open: true, user: u })}
                        className="p-1.5 rounded hover:bg-slate-100 text-slate-500"
                        title="Login History"
                      >
                        <FiClock className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => openEdit(u)}
                        className="p-1.5 rounded hover:bg-amber-50 text-slate-500 hover:text-amber-700"
                        title="Edit User"
                      >
                        <FiEdit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setResetModal({ open: true, user: u, newPassword: '' })}
                        className="p-1.5 rounded hover:bg-sky-50 text-slate-500 hover:text-sky-700"
                        title="Reset Password"
                      >
                        <FiKey className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => toggleStatus(u)}
                        className="p-1.5 rounded hover:bg-red-50 text-slate-500 hover:text-red-600"
                        title={u.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      >
                        <FiPower className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit User' : 'Create User'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Full Name *</label>
            <input
              type="text"
              className="input-field"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="label">Email *</label>
            <input
              type="email"
              className="input-field"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="label">Mobile Number</label>
            <input
              type="text"
              className="input-field"
              value={form.mobileNumber}
              onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Role *</label>
            <select
              className="input-field"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="ADMIN">Admin</option>
              <option value="BRANCH_MANAGER">Branch Manager</option>
              <option value="STAFF">Staff</option>
            </select>
          </div>
          {!editing && (
            <div className="sm:col-span-2">
              <label className="label">Initial Password *</label>
              <input
                type="password"
                minLength={6}
                className="input-field"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
            </div>
          )}

          {form.role !== 'ADMIN' && (
            <div className="sm:col-span-2">
              <label className="label">Assigned Branches</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-lg border border-slate-200 bg-slate-50">
                {branches.map((b) => (
                  <label key={b._id} className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.assignedBranches.includes(b._id)}
                      onChange={() => toggleBranch(b._id)}
                    />
                    <span>{b.branchCode} — {b.branchName}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="label">Granular Permissions</label>
            <div className="grid grid-cols-2 gap-2 p-3 rounded-lg border border-slate-200 bg-slate-50">
              {PERM_LABELS.map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(form.permissions[key])}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        permissions: { ...prev.permissions, [key]: e.target.checked },
                      }))
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              {editing ? 'Update User' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={resetModal.open}
        onClose={() => setResetModal({ open: false, user: null, newPassword: '' })}
        title="Reset User Password"
        subtitle={resetModal.user?.email}
        size="sm"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div>
            <label className="label">New Password (min 6 chars) *</label>
            <input
              type="password"
              minLength={6}
              required
              className="input-field"
              value={resetModal.newPassword}
              onChange={(e) => setResetModal({ ...resetModal, newPassword: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setResetModal({ open: false, user: null, newPassword: '' })}
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary">Reset Password</button>
          </div>
        </form>
      </Modal>

      {/* Login History Modal */}
      <Modal
        open={historyModal.open}
        onClose={() => setHistoryModal({ open: false, user: null })}
        title="Login History"
        subtitle={historyModal.user?.email}
        size="md"
      >
        {(historyModal.user?.loginHistory || []).length === 0 ? (
          <p className="text-sm text-slate-500">No login history recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {historyModal.user.loginHistory.map((h, i) => (
              <div key={i} className="p-3 rounded-lg border border-slate-200 text-xs">
                <p className="font-semibold text-navy-800">{formatDateTime(h.loggedInAt)}</p>
                <p className="text-slate-500 mt-0.5">IP: {h.ipAddress || 'Unknown'}</p>
                <p className="text-slate-400 truncate mt-0.5">{h.userAgent}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
