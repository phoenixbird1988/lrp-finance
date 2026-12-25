import React, { useEffect, useState, useCallback } from 'react';
import { FiLock, FiUnlock, FiCheckCircle, FiAlertTriangle, FiCalendar } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { extractErrorMessage } from '../../services/api';
import { formatINR, getTodayIST, formatDateDisplay, formatDateTime } from '../../utils/formatters';
import { Modal, StatusBadge, LoadingSpinner, StatCard } from '../../components/UI';

export default function DayClosingPage() {
  const { branches, selectedBranchId, hasPermission } = useAuth();
  const toast = useToast();

  const [branchId, setBranchId] = useState(
    selectedBranchId !== 'ALL' ? selectedBranchId : branches[0]?._id || ''
  );
  const [date, setDate] = useState(getTodayIST());
  const [preview, setPreview] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);

  const [physicalCash, setPhysicalCash] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reopenModal, setReopenModal] = useState({ open: false, id: null, reason: '', loading: false });

  useEffect(() => {
    if (selectedBranchId !== 'ALL') {
      setBranchId(selectedBranchId);
    } else if (!branchId && branches.length > 0) {
      setBranchId(branches[0]._id);
    }
  }, [selectedBranchId, branches, branchId]);

  const loadData = useCallback(async () => {
    if (!branchId) return;
    setLoading(true);
    try {
      const [prevRes, histRes] = await Promise.all([
        api.get('/day-closing/preview', { params: { branchId, date } }),
        api.get('/day-closing', { params: { branchId } }),
      ]);
      const p = prevRes.data.data;
      setPreview(p);
      setHistory(histRes.data.data || []);
      if (p.existingClosing && p.existingClosing.status !== 'REOPENED') {
        setPhysicalCash(String(p.existingClosing.physicalCash));
        setNotes(p.existingClosing.notes || '');
      } else {
        setPhysicalCash(String(p.expectedCash));
        setNotes('');
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load day closing data'));
    } finally {
      setLoading(false);
    }
  }, [branchId, date, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const expectedCash = preview?.expectedCash || 0;
  const enteredCash = parseFloat(String(physicalCash || '0').replace(/,/g, '')) || 0;
  const diff = Number((enteredCash - expectedCash).toFixed(2));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/day-closing', {
        branchId,
        closingDate: date,
        physicalCash: enteredCash,
        notes,
      });
      toast.success(res.data.message || 'Day closing submitted!');
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to submit day closing'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (id) => {
    try {
      const res = await api.post(`/day-closing/${id}/approve`);
      toast.success(res.data.message || 'Day closing approved and locked!');
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Approval failed'));
    }
  };

  const handleReopen = async () => {
    if (!reopenModal.reason || reopenModal.reason.trim().length < 3) {
      toast.error('Please enter a valid reopen reason.');
      return;
    }
    setReopenModal((prev) => ({ ...prev, loading: true }));
    try {
      await api.post(`/day-closing/${reopenModal.id}/reopen`, { reason: reopenModal.reason.trim() });
      toast.success('Day closing reopened.');
      setReopenModal({ open: false, id: null, reason: '', loading: false });
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to reopen day closing'));
      setReopenModal((prev) => ({ ...prev, loading: false }));
    }
  };

  const existing = preview?.existingClosing;
  const isLocked = existing && (existing.status === 'SUBMITTED' || existing.status === 'APPROVED');

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Day Closing & Cash Reconciliation</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Verify physical cash against ledger balance, submit, approve, and lock daily accounts
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="input-field w-auto"
          >
            {branches.map((b) => (
              <option key={b._id} value={b._id}>
                {b.branchCode} — {b.branchName}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input-field w-auto"
          />
        </div>
      </div>

      {loading || !preview ? (
        <LoadingSpinner label="Calculating closing balances..." />
      ) : (
        <>
          {existing && (
            <div
              className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                existing.status === 'APPROVED'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : existing.status === 'SUBMITTED'
                  ? 'bg-sky-50 border-sky-200 text-sky-900'
                  : 'bg-orange-50 border-orange-200 text-orange-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {isLocked ? <FiLock className="w-5 h-5" /> : <FiUnlock className="w-5 h-5" />}
                <div>
                  <p className="text-sm font-bold">
                    Account Status: {existing.status} ({formatDateDisplay(existing.closingDate)})
                  </p>
                  <p className="text-xs opacity-80">
                    Submitted by {existing.submittedBy?.name || '-'} at {formatDateTime(existing.submittedAt)}
                    {existing.approvedBy && ` • Approved by ${existing.approvedBy.name}`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {existing.status === 'SUBMITTED' && hasPermission('canApproveTransactions') && (
                  <button onClick={() => handleApprove(existing._id)} className="btn-credit text-xs py-1.5">
                    <FiCheckCircle className="w-4 h-4" /> Approve & Lock
                  </button>
                )}
                {isLocked && hasPermission('canReopenDay') && (
                  <button
                    onClick={() => setReopenModal({ open: true, id: existing._id, reason: '', loading: false })}
                    className="btn-secondary text-xs py-1.5"
                  >
                    <FiUnlock className="w-4 h-4" /> Reopen Day
                  </button>
                )}
              </div>
            </div>
          )}

          {preview.pendingApprovalCount > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-center gap-2 text-sm text-amber-900">
              <FiAlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <span>
                <strong>{preview.pendingApprovalCount}</strong> transaction(s) are pending approval on this date.
                Approve them before submitting day closing.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Opening Balance" value={formatINR(preview.summary.openingBalance)} tone="navy" />
            <StatCard title="Total Credit" value={formatINR(preview.summary.totalCredit)} tone="credit" />
            <StatCard title="Total Debit" value={formatINR(preview.summary.totalDebit)} tone="debit" />
            <StatCard title="Closing Balance" value={formatINR(preview.summary.closingBalance)} tone="navy" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Mode-wise breakdown */}
            <div className="card p-5 space-y-4">
              <h3 className="text-base font-bold text-navy-900">Payment Mode Closing Summary</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left">Mode</th>
                      <th className="px-3 py-2 text-right">Opening</th>
                      <th className="px-3 py-2 text-right">Credit</th>
                      <th className="px-3 py-2 text-right">Debit</th>
                      <th className="px-3 py-2 text-right">Closing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {['cash', 'bank', 'upi'].map((k) => {
                      const m = preview.summary.modeBalancesRupees[k];
                      return (
                        <tr key={k}>
                          <td className="px-3 py-2.5 font-semibold uppercase text-navy-800">{k}</td>
                          <td className="px-3 py-2.5 text-right">{formatINR(m.opening)}</td>
                          <td className="px-3 py-2.5 text-right text-credit-700">{formatINR(m.credit)}</td>
                          <td className="px-3 py-2.5 text-right text-debit-600">{formatINR(m.debit)}</td>
                          <td className="px-3 py-2.5 text-right font-bold">{formatINR(m.closing)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Physical Cash Verification Form */}
            <div className="card p-5">
              <h3 className="text-base font-bold text-navy-900 mb-3">Physical Cash Count Verification</h3>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4 bg-slate-50 rounded-xl p-3.5 border border-slate-200">
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">Expected Cash</p>
                    <p className="text-lg font-bold text-navy-900 mt-0.5">{formatINR(expectedCash)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">Cash Difference</p>
                    <p
                      className={`text-lg font-bold mt-0.5 ${
                        diff === 0 ? 'text-credit-700' : diff > 0 ? 'text-sky-700' : 'text-debit-600'
                      }`}
                    >
                      {diff > 0 ? '+' : ''}
                      {formatINR(diff)}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="label">Actual Physical Cash Count (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={isLocked || !hasPermission('canCloseDay')}
                    value={physicalCash}
                    onChange={(e) => setPhysicalCash(e.target.value)}
                    className="input-field font-semibold text-base"
                    required
                  />
                </div>

                <div>
                  <label className="label">Closing Notes / Variance Explanation</label>
                  <textarea
                    rows={2}
                    disabled={isLocked || !hasPermission('canCloseDay')}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional notes explaining any cash excess/shortage..."
                    className="input-field"
                  />
                </div>

                {!isLocked && hasPermission('canCloseDay') && (
                  <button
                    type="submit"
                    disabled={submitting || preview.pendingApprovalCount > 0}
                    className="btn-primary w-full"
                  >
                    <FiLock className="w-4 h-4" />
                    {submitting ? 'Submitting Closing...' : 'Submit Day Closing & Lock Transactions'}
                  </button>
                )}
              </form>
            </div>
          </div>

          {/* Closing History */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <FiCalendar className="w-4 h-4 text-navy-700" />
              <h3 className="text-base font-bold text-navy-900">Day Closing History</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-right">Opening</th>
                    <th className="px-4 py-3 text-right">Credit</th>
                    <th className="px-4 py-3 text-right">Debit</th>
                    <th className="px-4 py-3 text-right">Closing</th>
                    <th className="px-4 py-3 text-right">Physical Cash</th>
                    <th className="px-4 py-3 text-right">Difference</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        No day closing records submitted yet for this branch.
                      </td>
                    </tr>
                  ) : (
                    history.map((h) => (
                      <tr key={h._id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium">{formatDateDisplay(h.closingDate)}</td>
                        <td className="px-4 py-3 text-right">{formatINR(h.openingBalance)}</td>
                        <td className="px-4 py-3 text-right text-credit-700">{formatINR(h.totalCredit)}</td>
                        <td className="px-4 py-3 text-right text-debit-600">{formatINR(h.totalDebit)}</td>
                        <td className="px-4 py-3 text-right font-bold">{formatINR(h.closingBalance)}</td>
                        <td className="px-4 py-3 text-right">{formatINR(h.physicalCash)}</td>
                        <td
                          className={`px-4 py-3 text-right font-semibold ${
                            h.cashDifference === 0 ? 'text-credit-700' : 'text-debit-600'
                          }`}
                        >
                          {formatINR(h.cashDifference)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <StatusBadge status={h.status} />
                        </td>
                        <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                          {h.status === 'SUBMITTED' && hasPermission('canApproveTransactions') && (
                            <button
                              onClick={() => handleApprove(h._id)}
                              className="text-xs font-semibold text-emerald-700 hover:underline"
                            >
                              Approve
                            </button>
                          )}
                          {(h.status === 'SUBMITTED' || h.status === 'APPROVED') &&
                            hasPermission('canReopenDay') && (
                              <button
                                onClick={() => setReopenModal({ open: true, id: h._id, reason: '', loading: false })}
                                className="text-xs font-semibold text-orange-700 hover:underline ml-2"
                              >
                                Reopen
                              </button>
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

      <Modal
        open={reopenModal.open}
        onClose={() => setReopenModal({ open: false, id: null, reason: '', loading: false })}
        title="Reopen Closed Day Account"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Reopening unlocks this day&apos;s transactions for authorized corrections and records your
            reason in the audit log.
          </p>
          <div>
            <label className="label">Authorization Reason *</label>
            <textarea
              rows={3}
              value={reopenModal.reason}
              onChange={(e) => setReopenModal((prev) => ({ ...prev, reason: e.target.value }))}
              className="input-field"
              placeholder="Explain why this day needs to be reopened..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              className="btn-secondary"
              onClick={() => setReopenModal({ open: false, id: null, reason: '', loading: false })}
            >
              Cancel
            </button>
            <button className="btn-primary" disabled={reopenModal.loading} onClick={handleReopen}>
              {reopenModal.loading ? 'Reopening...' : 'Confirm Reopen'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
