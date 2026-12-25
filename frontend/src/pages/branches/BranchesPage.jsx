import React, { useEffect, useState, useCallback } from 'react';
import { FiPlus, FiEdit2, FiPower, FiMapPin, FiPhone } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { extractErrorMessage } from '../../services/api';
import { formatINR, getTodayIST, formatDateDisplay } from '../../utils/formatters';
import { Modal, StatusBadge, LoadingSpinner } from '../../components/UI';

export default function BranchesPage() {
  const { user, refreshReferenceData } = useAuth();
  const toast = useToast();
  const [branches, setBranches] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    branchName: '',
    branchCode: '',
    address: '',
    contactNumber: '',
    branchManager: '',
    openingDate: getTodayIST(),
    openingCash: '0',
    openingBank: '0',
    openingUpi: '0',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const brRes = await api.get('/branches');
      setBranches(brRes.data.data || []);
      if (user?.role === 'ADMIN') {
        const uRes = await api.get('/users');
        setUsers(uRes.data.data || []);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load branches'));
    } finally {
      setLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      branchName: '',
      branchCode: '',
      address: '',
      contactNumber: '',
      branchManager: '',
      openingDate: getTodayIST(),
      openingCash: '0',
      openingBank: '0',
      openingUpi: '0',
    });
    setModalOpen(true);
  };

  const openEdit = (branch) => {
    setEditing(branch);
    setForm({
      branchName: branch.branchName,
      branchCode: branch.branchCode,
      address: branch.address || '',
      contactNumber: branch.contactNumber || '',
      branchManager: branch.branchManager?._id || '',
      openingDate: branch.openingDate,
      openingCash: String(branch.openingBalancesByModeRupees?.cash || 0),
      openingBank: String(branch.openingBalancesByModeRupees?.bank || 0),
      openingUpi: String(branch.openingBalancesByModeRupees?.upi || 0),
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editing) {
        await api.put(`/branches/${editing._id}`, {
          branchName: form.branchName,
          branchCode: form.branchCode,
          address: form.address,
          contactNumber: form.contactNumber,
          branchManager: form.branchManager || null,
        });
        toast.success('Branch updated successfully');
      } else {
        await api.post('/branches', {
          branchName: form.branchName,
          branchCode: form.branchCode,
          address: form.address,
          contactNumber: form.contactNumber,
          branchManager: form.branchManager || null,
          openingDate: form.openingDate,
          openingCash: form.openingCash || 0,
          openingBank: form.openingBank || 0,
          openingUpi: form.openingUpi || 0,
        });
        toast.success('Branch created successfully');
      }
      setModalOpen(false);
      await refreshReferenceData();
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save branch'));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (branch) => {
    const nextStatus = branch.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await api.patch(`/branches/${branch._id}/status`, { status: nextStatus });
      toast.success(`Branch ${nextStatus === 'ACTIVE' ? 'activated' : 'deactivated'}`);
      await refreshReferenceData();
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update branch status'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Branch Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            View branch balances, opening funds, managers, and operational status
          </p>
        </div>
        {user?.role === 'ADMIN' && (
          <button onClick={openCreate} className="btn-primary">
            <FiPlus className="w-4 h-4" /> New Branch
          </button>
        )}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading branches..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {branches.map((b) => (
            <div key={b._id} className="card p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded bg-navy-100 text-navy-800 font-mono text-xs font-bold mb-1">
                      {b.branchCode}
                    </span>
                    <h3 className="text-lg font-bold text-navy-900">{b.branchName}</h3>
                  </div>
                  <StatusBadge status={b.status} />
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                  {b.address && (
                    <p className="flex items-start gap-2">
                      <FiMapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
                      <span>{b.address}</span>
                    </p>
                  )}
                  {b.contactNumber && (
                    <p className="flex items-center gap-2">
                      <FiPhone className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      <span>{b.contactNumber}</span>
                    </p>
                  )}
                  <p>
                    Manager: <strong className="text-slate-800">{b.branchManager?.name || 'Unassigned'}</strong>
                  </p>
                  <p>
                    Opening Date: <strong className="text-slate-800">{formatDateDisplay(b.openingDate)}</strong>
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-[11px] uppercase font-semibold text-slate-400">Current Balance</p>
                    <p className="font-bold text-navy-900">{formatINR(b.currentBalance)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase font-semibold text-slate-400">Initial Opening</p>
                    <p className="font-semibold text-slate-700">{formatINR(b.initialOpeningBalance)}</p>
                  </div>
                </div>

                {b.modeBalancesRupees && (
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
                    <div className="rounded-lg bg-emerald-50 p-1.5">
                      <p className="text-emerald-700 font-semibold">Cash</p>
                      <p className="font-bold text-navy-900">{formatINR(b.modeBalancesRupees.cash.closing)}</p>
                    </div>
                    <div className="rounded-lg bg-navy-50 p-1.5">
                      <p className="text-navy-700 font-semibold">Bank</p>
                      <p className="font-bold text-navy-900">{formatINR(b.modeBalancesRupees.bank.closing)}</p>
                    </div>
                    <div className="rounded-lg bg-sky-50 p-1.5">
                      <p className="text-sky-700 font-semibold">UPI</p>
                      <p className="font-bold text-navy-900">{formatINR(b.modeBalancesRupees.upi.closing)}</p>
                    </div>
                  </div>
                )}
              </div>

              {user?.role === 'ADMIN' && (
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button onClick={() => openEdit(b)} className="btn-secondary text-xs py-1.5 px-3">
                    <FiEdit2 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    onClick={() => toggleStatus(b)}
                    className={`btn-secondary text-xs py-1.5 px-3 ${
                      b.status === 'ACTIVE' ? 'hover:text-red-600' : 'hover:text-emerald-700'
                    }`}
                  >
                    <FiPower className="w-3.5 h-3.5" />
                    {b.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Branch' : 'Create New Branch'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Branch Name *</label>
            <input
              type="text"
              className="input-field"
              value={form.branchName}
              onChange={(e) => setForm({ ...form, branchName: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="label">Branch Code *</label>
            <input
              type="text"
              className="input-field uppercase"
              placeholder="e.g., TRZ04"
              value={form.branchCode}
              onChange={(e) => setForm({ ...form, branchCode: e.target.value.toUpperCase() })}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Address</label>
            <input
              type="text"
              className="input-field"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Contact Number</label>
            <input
              type="text"
              className="input-field"
              value={form.contactNumber}
              onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Branch Manager</label>
            <select
              className="input-field"
              value={form.branchManager}
              onChange={(e) => setForm({ ...form, branchManager: e.target.value })}
            >
              <option value="">Unassigned</option>
              {users
                .filter((u) => u.status === 'ACTIVE')
                .map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} ({u.role})
                  </option>
                ))}
            </select>
          </div>

          {!editing && (
            <>
              <div>
                <label className="label">Opening Date *</label>
                <input
                  type="date"
                  className="input-field"
                  value={form.openingDate}
                  onChange={(e) => setForm({ ...form, openingDate: e.target.value })}
                  required
                />
              </div>
              <div className="hidden sm:block" />
              <div>
                <label className="label">Opening Cash Balance (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input-field"
                  value={form.openingCash}
                  onChange={(e) => setForm({ ...form, openingCash: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Opening Bank Balance (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input-field"
                  value={form.openingBank}
                  onChange={(e) => setForm({ ...form, openingBank: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Opening UPI Balance (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input-field"
                  value={form.openingUpi}
                  onChange={(e) => setForm({ ...form, openingUpi: e.target.value })}
                />
              </div>
            </>
          )}

          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Saving...' : editing ? 'Update Branch' : 'Create Branch'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
