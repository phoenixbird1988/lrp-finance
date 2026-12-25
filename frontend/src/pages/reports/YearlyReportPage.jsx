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
import {
  formatINR,
  formatINRCompact,
  getCurrentFinancialYear,
  getFinancialYearOptions,
} from '../../utils/formatters';
import { StatCard, LoadingSpinner } from '../../components/UI';
import ReportExportBar from '../../components/ReportExportBar';

export default function YearlyReportPage() {
  const { branches, selectedBranchId } = useAuth();
  const toast = useToast();

  const [branchId, setBranchId] = useState(selectedBranchId);
  const [financialYear, setFinancialYear] = useState(getCurrentFinancialYear());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const fyOptions = getFinancialYearOptions(6);

  useEffect(() => {
    setBranchId(selectedBranchId);
  }, [selectedBranchId]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/reports/yearly', { params: { branchId, financialYear } });
      setReport(res.data.data);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load yearly report'));
    } finally {
      setLoading(false);
    }
  }, [branchId, financialYear, toast]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Yearly Report (Indian Financial Year)</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            FY {financialYear} (April {financialYear.slice(0, 4)} to March{' '}
            {Number(financialYear.slice(0, 4)) + 1})
          </p>
        </div>
        <ReportExportBar reportType="YEARLY" params={{ branchId, financialYear }} />
      </div>

      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl no-print">
        <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="input-field">
          <option value="ALL">All Authorized Branches</option>
          {branches.map((b) => (
            <option key={b._id} value={b._id}>
              {b.branchCode} — {b.branchName}
            </option>
          ))}
        </select>
        <select
          value={financialYear}
          onChange={(e) => setFinancialYear(e.target.value)}
          className="input-field"
        >
          {fyOptions.map((fy) => (
            <option key={fy} value={fy}>
              FY {fy} (Apr–Mar)
            </option>
          ))}
        </select>
      </div>

      {loading || !report ? (
        <LoadingSpinner label="Generating annual financial report..." />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <StatCard title="Opening Balance" value={formatINR(report.summary.openingBalance)} tone="navy" />
            <StatCard title="Annual Total Credit" value={formatINR(report.summary.totalCredit)} tone="credit" />
            <StatCard title="Annual Total Debit" value={formatINR(report.summary.totalDebit)} tone="debit" />
            <StatCard
              title="Annual Net Movement"
              value={formatINR(report.summary.netMovement)}
              tone={report.summary.netMovement >= 0 ? 'credit' : 'debit'}
            />
            <StatCard title="Closing Balance" value={formatINR(report.summary.closingBalance)} tone="navy" />
          </div>

          <div className="card p-5">
            <h3 className="text-base font-bold text-navy-900 mb-3">
              Monthly Comparison — FY {report.financialYear}
            </h3>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.monthlyRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={formatINRCompact} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => formatINR(v)} />
                  <Legend />
                  <Bar dataKey="credit" name="Credit" fill="#15803d" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="debit" name="Debit" fill="#dc2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-navy-900 text-white text-xs uppercase tracking-wide">
                  <tr>
                    <th className="px-4 py-3 text-left">Month</th>
                    <th className="px-4 py-3 text-right">Credit</th>
                    <th className="px-4 py-3 text-right">Debit</th>
                    <th className="px-4 py-3 text-right">Net Movement</th>
                    <th className="px-4 py-3 text-right">Closing Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.monthlyRows.map((m) => (
                    <tr key={m.yearMonth} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-navy-900">
                        {m.month} {m.year}
                      </td>
                      <td className="px-4 py-2.5 text-right text-credit-700 font-medium">
                        {formatINR(m.credit)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-debit-600 font-medium">
                        {formatINR(m.debit)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-semibold ${
                          m.netMovement >= 0 ? 'text-credit-700' : 'text-debit-600'
                        }`}
                      >
                        {formatINR(m.netMovement)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-navy-900">
                        {formatINR(m.closingBalance)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-navy-50 font-bold border-t-2 border-navy-200">
                    <td className="px-4 py-3 text-navy-900">Annual Total (FY {report.financialYear})</td>
                    <td className="px-4 py-3 text-right text-credit-700">
                      {formatINR(report.summary.totalCredit)}
                    </td>
                    <td className="px-4 py-3 text-right text-debit-600">
                      {formatINR(report.summary.totalDebit)}
                    </td>
                    <td className="px-4 py-3 text-right text-navy-900">
                      {formatINR(report.summary.netMovement)}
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
