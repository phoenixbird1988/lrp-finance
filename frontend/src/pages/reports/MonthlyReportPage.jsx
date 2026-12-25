import React, { useState, useEffect, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { extractErrorMessage } from '../../services/api';
import { formatINR, formatINRCompact, getTodayIST, formatDateDisplay, MONTHS } from '../../utils/formatters';
import { StatCard, LoadingSpinner } from '../../components/UI';
import ReportExportBar from '../../components/ReportExportBar';

export default function MonthlyReportPage() {
  const { branches, selectedBranchId } = useAuth();
  const toast = useToast();
  const today = getTodayIST().split('-').map(Number);

  const [branchId, setBranchId] = useState(selectedBranchId);
  const [month, setMonth] = useState(today[1]);
  const [year, setYear] = useState(today[0]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setBranchId(selectedBranchId);
  }, [selectedBranchId]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/reports/monthly', { params: { branchId, month, year } });
      setReport(res.data.data);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load monthly report'));
    } finally {
      setLoading(false);
    }
  }, [branchId, month, year, toast]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const monthLabel = MONTHS.find((m) => m.value === Number(month))?.label || '';
  const yearOptions = [];
  for (let y = today[0] + 1; y >= today[0] - 5; y -= 1) yearOptions.push(y);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Monthly Financial Report</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {monthLabel} {year} • Date-wise credit, debit & closing reconciliation
          </p>
        </div>
        <ReportExportBar reportType="MONTHLY" params={{ branchId, month, year }} />
      </div>

      <div className="card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 no-print">
        <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="input-field">
          <option value="ALL">All Authorized Branches</option>
          {branches.map((b) => (
            <option key={b._id} value={b._id}>
              {b.branchCode} — {b.branchName}
            </option>
          ))}
        </select>
        <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="input-field">
          {MONTHS.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="input-field">
          {yearOptions.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>

      {loading || !report ? (
        <LoadingSpinner label="Generating monthly report..." />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <StatCard title="Opening Balance" value={formatINR(report.summary.openingBalance)} tone="navy" />
            <StatCard title="Total Credit" value={formatINR(report.summary.totalCredit)} tone="credit" />
            <StatCard title="Total Debit" value={formatINR(report.summary.totalDebit)} tone="debit" />
            <StatCard
              title="Net Movement"
              value={formatINR(report.summary.netMovement)}
              tone={report.summary.netMovement >= 0 ? 'credit' : 'debit'}
            />
            <StatCard title="Closing Balance" value={formatINR(report.summary.closingBalance)} tone="navy" />
          </div>

          <div className="card p-5">
            <h3 className="text-base font-bold text-navy-900 mb-3">
              Daily Credit vs Debit — {monthLabel} {year}
            </h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.dailyRows.map((d) => ({ ...d, day: d.date.slice(8) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={formatINRCompact} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => formatINR(v)} />
                  <Legend />
                  <Bar dataKey="credit" name="Credit" fill="#15803d" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="debit" name="Debit" fill="#dc2626" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-navy-900 text-white text-xs uppercase tracking-wide">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-right">Credit</th>
                    <th className="px-4 py-3 text-right">Debit</th>
                    <th className="px-4 py-3 text-right">Closing Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.dailyRows.map((row) => (
                    <tr key={row.date} className={row.transactionCount > 0 ? 'bg-white' : 'bg-slate-50/40 text-slate-500'}>
                      <td className="px-4 py-2.5 font-medium">{formatDateDisplay(row.date)}</td>
                      <td className="px-4 py-2.5 text-right text-credit-700 font-medium">
                        {formatINR(row.credit)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-debit-600 font-medium">
                        {formatINR(row.debit)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-navy-900">
                        {formatINR(row.closingBalance)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-navy-50 font-bold border-t-2 border-navy-200">
                    <td className="px-4 py-3 text-navy-900">Monthly Total</td>
                    <td className="px-4 py-3 text-right text-credit-700">
                      {formatINR(report.summary.totalCredit)}
                    </td>
                    <td className="px-4 py-3 text-right text-debit-600">
                      {formatINR(report.summary.totalDebit)}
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
