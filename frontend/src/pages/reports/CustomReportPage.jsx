import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { extractErrorMessage } from '../../services/api';
import { formatINR, getTodayIST, formatDateDisplay } from '../../utils/formatters';
import { StatCard, LoadingSpinner } from '../../components/UI';
import ReportExportBar from '../../components/ReportExportBar';

export default function CustomReportPage() {
  const { branches, selectedBranchId, categories, paymentModes } = useAuth();
  const toast = useToast();

  const today = getTodayIST();
  const defaultStart = `${today.slice(0, 7)}-01`;

  const [branchId, setBranchId] = useState(selectedBranchId);
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(today);
  const [txType, setTxType] = useState('ALL');
  const [categoryId, setCategoryId] = useState('ALL');
  const [paymentMode, setPaymentMode] = useState('ALL');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setBranchId(selectedBranchId);
  }, [selectedBranchId]);

  const fetchReport = useCallback(async () => {
    if (!startDate || !endDate) return;
    setLoading(true);
    try {
      const params = { branchId, startDate, endDate };
      if (txType !== 'ALL') params.type = txType;
      if (categoryId !== 'ALL') params.categoryId = categoryId;
      if (paymentMode !== 'ALL') params.paymentMode = paymentMode;
      const res = await api.get('/reports/custom', { params });
      setReport(res.data.data);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to generate custom report'));
    } finally {
      setLoading(false);
    }
  }, [branchId, startDate, endDate, txType, categoryId, paymentMode, toast]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const exportParams = {
    branchId,
    startDate,
    endDate,
    ...(txType !== 'ALL' ? { transactionType: txType } : {}),
    ...(categoryId !== 'ALL' ? { categoryId } : {}),
    ...(paymentMode !== 'ALL' ? { paymentMode } : {}),
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Custom Date Range Report</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {formatDateDisplay(startDate)} to {formatDateDisplay(endDate)}
          </p>
        </div>
        <ReportExportBar reportType="CUSTOM" params={exportParams} />
      </div>

      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 no-print">
        <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="input-field">
          <option value="ALL">All Branches</option>
          {branches.map((b) => (
            <option key={b._id} value={b._id}>{b.branchCode} — {b.branchName}</option>
          ))}
        </select>
        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input-field" />
        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input-field" />
        <select value={txType} onChange={(e) => setTxType(e.target.value)} className="input-field">
          <option value="ALL">Credit & Debit</option>
          <option value="CREDIT">Credit Only</option>
          <option value="DEBIT">Debit Only</option>
        </select>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="input-field">
          <option value="ALL">All Categories</option>
          {categories.map((c) => (
            <option key={c._id} value={c._id}>{c.name}</option>
          ))}
        </select>
        <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className="input-field">
          <option value="ALL">All Modes</option>
          {paymentModes.map((m) => (
            <option key={m._id} value={m.name}>{m.name}</option>
          ))}
        </select>
      </div>

      {loading || !report ? (
        <LoadingSpinner label="Generating custom report..." />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <StatCard title="Opening Balance" value={formatINR(report.summary.openingBalance)} tone="navy" />
            <StatCard title="Total Credit" value={formatINR(report.summary.totalCredit)} tone="credit" />
            <StatCard title="Total Debit" value={formatINR(report.summary.totalDebit)} tone="debit" />
            <StatCard title="Net Movement" value={formatINR(report.summary.netMovement)} tone={report.summary.netMovement >= 0 ? 'credit' : 'debit'} />
            <StatCard title="Closing Balance" value={formatINR(report.summary.closingBalance)} tone="navy" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card p-4">
              <h3 className="text-sm font-bold text-navy-900 mb-3">Category Summary</h3>
              <div className="divide-y divide-slate-100 text-sm">
                {report.categoryBreakdown.length === 0 ? (
                  <p className="text-slate-400 py-4 text-center">No data</p>
                ) : (
                  report.categoryBreakdown.map((c, idx) => (
                    <div key={idx} className="flex items-center justify-between py-2">
                      <span className="text-slate-700">
                        {c.categoryName} <span className="text-xs text-slate-400">({c.count} txn)</span>
                      </span>
                      <span className={`font-semibold ${c.type === 'CREDIT' ? 'text-credit-700' : 'text-debit-600'}`}>
                        {formatINR(c.amount)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="card p-4">
              <h3 className="text-sm font-bold text-navy-900 mb-3">Payment Mode Summary</h3>
              <div className="divide-y divide-slate-100 text-sm">
                {report.modeBreakdown.length === 0 ? (
                  <p className="text-slate-400 py-4 text-center">No data</p>
                ) : (
                  report.modeBreakdown.map((m, idx) => (
                    <div key={idx} className="flex items-center justify-between py-2">
                      <span className="text-slate-700">
                        {m.paymentMode} ({m.type}) <span className="text-xs text-slate-400">({m.count} txn)</span>
                      </span>
                      <span className={`font-semibold ${m.type === 'CREDIT' ? 'text-credit-700' : 'text-debit-600'}`}>
                        {formatINR(m.amount)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-navy-900 text-white text-xs uppercase tracking-wide">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Transaction No</th>
                    <th className="px-4 py-3 text-left">Branch</th>
                    <th className="px-4 py-3 text-left">Description</th>
                    <th className="px-4 py-3 text-right">Credit</th>
                    <th className="px-4 py-3 text-right">Debit</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        No transactions found in the selected date range.
                      </td>
                    </tr>
                  ) : (
                    report.rows.map((r) => (
                      <tr key={r._id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 whitespace-nowrap">{formatDateDisplay(r.date)}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-navy-800 whitespace-nowrap">
                          {r.transactionNumber}
                        </td>
                        <td className="px-4 py-2.5">{r.branchCode}</td>
                        <td className="px-4 py-2.5">
                          <span className="font-medium">{r.description}</span>
                          <span className="block text-[11px] text-slate-500">
                            {r.categoryName} • {r.paymentMode}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right text-credit-700 font-semibold">
                          {r.credit > 0 ? formatINR(r.credit) : '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right text-debit-600 font-semibold">
                          {r.debit > 0 ? formatINR(r.debit) : '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-navy-900">
                          {formatINR(r.balance)}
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
    </div>
  );
}
