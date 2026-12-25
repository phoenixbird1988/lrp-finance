import React, { useEffect, useState, useCallback } from 'react';
import { FiPlus, FiCheck, FiX } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { extractErrorMessage } from '../../services/api';
import { formatINR, getTodayIST, formatDateDisplay } from '../../utils/formatters';
import { Modal, StatusBadge, LoadingSpinner, StatCard } from '../../components/UI';

export default function BalanceAdjustmentsPage() {
  const { user, branches, selectedBranchId, hasPermission } = useAuth();
  const toast = useToast();
  const [date, setDate] = useState(getTodayIST());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    branchId: '',
    effectiveDate: getTodayIST(),
    cashAmount: '0',
    bankAmount: '0',
    upiAmount: '0',
    reason: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const loadBalances = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/balances', { params: { branchId: selectedBranchId, date } });
      setData(res.data.data);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load balances'));
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, date, toast]);

  useEffect(() => {
    loadBalances();
  }, [loadBalances]);

  const openModal = () => {
    setForm({
      branchId: selectedBranchId !== 'ALL' ? selectedBranchId : branches[0]?._id || '',
      effectiveDate: date,
      cashAmount: '0',
      bankAmount: '0',
      upiAmount: '0',
      reason: '',
    });
    setModalOpen(true);
  };

  const handleCreateAdjustment = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/balances/adjustments', form);
      toast.success(res.data.message || 'Adjustment saved');
      setModalOpen(false);
      loadBalances();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to create adjustment'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (id, action) => {
    try {
      await api.post(`/balances/adjustments/${id}/approve`, { action });
      toast.success(`Adjustment ${action === 'APPROVE' ? 'approved' : 'rejected'}`);
      loadBalances();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Action failed'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Branch & Mode-wise Balances</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track Cash, Bank, and UPI balances with audited balance adjustment workflow
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input-field w-auto" />
          {hasPermission('canAdjustBalances') && (
            <button onClick={openModal} className="btn-primary">
              <FiPlus className="w-4 h-4" /> Balance Adjustment
            </button>
          )}
        </div>
      </div>

      {loading || !data ? (
        <LoadingSpinner label="Computing ledger balances..." />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Opening Balance" value={formatINR(data.consolidated.openingBalance)} tone="navy" />
            <StatCard
              title="Cash Closing"
              value={formatINR(data.consolidated.modeBalancesRupees.cash.closing)}
              tone="credit"
            />
            <StatCard
              title="Bank Closing"
              value={formatINR(data.consolidated.modeBalancesRupees.bank.closing)}
              tone="navy"
            />
            <StatCard
              title="UPI Closing"
              value={formatINR(data.consolidated.modeBalancesRupees.upi.closing)}
              tone="navy"
            />
          </div>

          {/* Branch Breakdown */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-navy-900">Branch-wise Balance Breakdown</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Branch</th>
                    <th className="px-4 py-3 text-right">Opening</th>
                    <th className="px-4 py-3 text-right">Credit</th>
                    <th className="px-4 py-3 text-right">Debit</th>
                    <th className="px-4 py-3 text-right">Cash</th>
                    <th className="px-4 py-3 text-right">Bank</th>
                    <th className="px-4 py-3 text-right">UPI</th>
                    <th className="px-4 py-3 text-right">Total Closing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.branchBreakdown.map((b) => (
                    <tr key={b.branchId} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-navy-900">
                        {b.branchCode} — {b.branchName}
                      </td>
                      <td className="px-4 py-3 text-right">{formatINR(b.openingBalance)}</td>
                      <td className="px-4 py-3 text-right text-credit-700">{formatINR(b.totalCredit)}</td>
                      <td className="px-4 py-3 text-right text-debit-600">{formatINR(b.totalDebit)}</td>
                      <td className="px-4 py-3 text-right">{formatINR(b.modeBalancesRupees.cash.closing)}</td>
                      <td className="px-4 py-3 text-right">{formatINR(b.modeBalancesRupees.bank.closing)}</td>
                      <td className="px-4 py-3 text-right">{formatINR(b.modeBalancesRupees.upi.closing)}</td>
                      <td className="px-4 py-3 text-right font-bold text-navy-900">
                        {formatINR(b.closingBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Adjustment History */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-navy-900">Audited Balance Adjustments</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Effective Date</th>
                    <th className="px-4 py-3 text-left">Branch</th>
                    <th className="px-4 py-3 text-right">Cash Adj</th>
                    <th className="px-4 py-3 text-right">Bank Adj</th>
                    <th className="px-4 py-3 text-right">UPI Adj</th>
                    <th className="px-4 py-3 text-left">Reason</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.adjustments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        No balance adjustments recorded.
                      </td>
                    </tr>
                  ) : (
                    data.adjustments.map((adj) => (
                      <tr key={adj._id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">{formatDateDisplay(adj.effectiveDate)}</td>
                        <td className="px-4 py-3 font-medium">{adj.branchId?.branchCode || '-'}</td>
                        <td className="px-4 py-3 text-right">{formatINR(adj.cash)}</td>
                        <td className="px-4 py-3 text-right">{formatINR(adj.bank)}</td>
                        <td className="px-4 py-3 text-right">{formatINR(adj.upi)}</td>
                        <td className="px-4 py-3 max-w-xs truncate">{adj.reason}</td>
                        <td className="px-4 py-3 text-center">
                          <StatusBadge status={adj.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          {adj.status === 'PENDING' && user?.role === 'ADMIN' && (
                            <div className="inline-flex gap-1">
                              <button
                                onClick={() => handleDecision(adj._id, 'APPROVE')}
                                className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50"
                                title="Approve"
                              >
                                <FiCheck className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDecision(adj._id, 'REJECT')}
                                className="p-1.5 rounded text-red-600 hover:bg-red-50"
                                title="Reject"
                              >
                                <FiX className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Balance Adjustment" size="md">
        <form onSubmit={handleCreateAdjustment} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Branch *</label>
              <select
                className="input-field"
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                required
              >
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.branchCode} — {b.branchName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Effective Date *</label>
              <input
                type="date"
                className="input-field"
                value={form.effectiveDate}
                onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })}
                required
              />
            </div>
          </div>
          <p className="text-xs text-slate-500">Use positive numbers to increase balance or negative numbers to decrease.</p>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label">Cash Adj (₹)</label>
              <input
                type="number"
                step="0.01"
                className="input-field"
                value={form.cashAmount}
                onChange={(e) => setForm({ ...form, cashAmount: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Bank Adj (₹)</label>
              <input
                type="number"
                step="0.01"
                className="input-field"
                value={form.bankAmount}
                onChange={(e) => setForm({ ...form, bankAmount: e.target.value })}
              />
            </div>
            <div>
              <label className="label">UPI Adj (₹)</label>
              <input
                type="number"
                step="0.01"
                className="input-field"
                value={form.upiAmount}
                onChange={(e) => setForm({ ...form, upiAmount: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="label">Reason *</label>
            <textarea
              rows={2}
              className="input-field"
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Audit explanation for balance adjustment..."
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Saving...' : 'Submit Adjustment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
