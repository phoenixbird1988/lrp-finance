import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { extractErrorMessage } from '../../services/api';
import { formatINR, getTodayIST, formatDateDisplay } from '../../utils/formatters';
import { StatCard, LoadingSpinner } from '../../components/UI';
import ReportExportBar from '../../components/ReportExportBar';

export default function DailyReportPage() {
  const { branches, selectedBranchId, categories, paymentModes } = useAuth();
  const toast = useToast();

  const [branchId, setBranchId] = useState(selectedBranchId);
  const [date, setDate] = useState(getTodayIST());
  const [txType, setTxType] = useState('ALL');
  const [categoryId, setCategoryId] = useState('ALL');
  const [paymentMode, setPaymentMode] = useState('ALL');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setBranchId(selectedBranchId);
  }, [selectedBranchId]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = { branchId, date };
      if (txType !== 'ALL') params.type = txType;
      if (categoryId !== 'ALL') params.categoryId = categoryId;
      if (paymentMode !== 'ALL') params.paymentMode = paymentMode;
      const res = await api.get('/reports/daily', { params });
      setReport(res.data.data);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load daily report'));
    } finally {
      setLoading(false);
    }
  }, [branchId, date, txType, categoryId, paymentMode, toast]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const exportParams = {
    branchId,
    date,
    ...(txType !== 'ALL' ? { transactionType: txType } : {}),
    ...(categoryId !== 'ALL' ? { categoryId } : {}),
    ...(paymentMode !== 'ALL' ? { paymentMode } : {}),
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Daily Financial Report</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Date: {formatDateDisplay(date)} • Running ledger balance statement
          </p>
        </div>
        <ReportExportBar reportType="DAILY" params={exportParams} />
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 no-print">
        <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="input-field">
          <option value="ALL">All Authorized Branches</option>
          {branches.map((b) => (
            <option key={b._id} value={b._id}>
              {b.branchCode} — {b.branchName}
            </option>
          ))}
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input-field" />
        <select value={txType} onChange={(e) => setTxType(e.target.value)} className="input-field">
          <option value="ALL">Credit & Debit</option>
          <option value="CREDIT">Credit Only</option>
          <option value="DEBIT">Debit Only</option>
        </select>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="input-field">
          <option value="ALL">All Categories</option>
          {categories.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </select>
        <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className="input-field">
          <option value="ALL">All Payment Modes</option>
          {paymentModes.map((m) => (
            <option key={m._id} value={m.name}>
              {m.name}
            </option>
          ))}
        </select>
      </div>

      {loading || !report ? (
        <LoadingSpinner label="Generating daily report..." />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <StatCard title="Opening Balance" value={formatINR(report.summary.openingBalance)} tone="navy" />
            <StatCard title="Total Credit" value={formatINR(report.summary.totalCredit)} tone="credit" />
            <StatCard title="Total Debit" value={formatINR(report.summary.totalDebit)} tone="debit" />
            <StatCard title="Closing Balance" value={formatINR(report.summary.closingBalance)} tone="navy" />
            <StatCard title="Transactions" value={String(report.summary.filteredTransactionCount)} tone="navy" />
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-navy-900 text-white text-xs uppercase tracking-wide">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Transaction No</th>
                    <th className="px-4 py-3 text-left">Description</th>
                    <th className="px-4 py-3 text-right">Credit</th>
                    <th className="px-4 py-3 text-right">Debit</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr className="bg-slate-50 font-semibold">
                    <td className="px-4 py-2.5">{formatDateDisplay(report.date)}</td>
                    <td className="px-4 py-2.5 text-slate-500">OPENING</td>
                    <td className="px-4 py-2.5 text-slate-700">Opening Balance Brought Forward</td>
                    <td className="px-4 py-2.5 text-right">-</td>
                    <td className="px-4 py-2.5 text-right">-</td>
                    <td className="px-4 py-2.5 text-right text-navy-900">
                      {formatINR(report.summary.openingBalance)}
                    </td>
                  </tr>
                  {report.rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No posted transactions recorded on this date.
                      </td>
                    </tr>
                  ) : (
                    report.rows.map((r) => (
                      <tr key={r._id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 whitespace-nowrap">{formatDateDisplay(r.date)}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-navy-800 whitespace-nowrap">
                          {r.transactionNumber}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="font-medium text-slate-800">{r.description}</span>
                          <span className="block text-[11px] text-slate-500">
                            {r.branchCode} • {r.categoryName} • {r.paymentMode}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-credit-700 whitespace-nowrap">
                          {r.credit > 0 ? formatINR(r.credit) : '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-debit-600 whitespace-nowrap">
                          {r.debit > 0 ? formatINR(r.debit) : '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-navy-900 whitespace-nowrap">
                          {formatINR(r.balance)}
                        </td>
                      </tr>
                    ))
                  )}
                  <tr className="bg-navy-50 font-bold border-t-2 border-navy-200">
                    <td colSpan={3} className="px-4 py-3 text-navy-900">
                      Closing Totals
                    </td>
                    <td className="px-4 py-3 text-right text-credit-700">
                      {formatINR(report.summary.filteredCredit)}
                    </td>
                    <td className="px-4 py-3 text-right text-debit-600">
                      {formatINR(report.summary.filteredDebit)}
                    </td>
                    <td className="px-4 py-3 text-right text-navy-900">
                      {formatINR(report.summary.closingBalance)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
