import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  FiArrowDownLeft,
  FiArrowUpRight,
  FiDollarSign,
  FiTrendingUp,
  FiTrendingDown,
  FiPlusCircle,
  FiMinusCircle,
  FiArrowRight,
  FiCreditCard,
  FiSmartphone,
} from 'react-icons/fi';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { extractErrorMessage } from '../../services/api';
import { formatINR, formatINRCompact, getTodayIST, formatDateDisplay } from '../../utils/formatters';
import { StatCard, LoadingSpinner, StatusBadge } from '../../components/UI';
import TransactionFormModal from '../transactions/TransactionFormModal';

const PIE_COLORS = ['#0f2942', '#15803d', '#0284c7', '#d97706', '#7c3aed', '#dc2626'];

export default function DashboardPage() {
  const { selectedBranchId, branches } = useAuth();
  const toast = useToast();
  const [selectedDate, setSelectedDate] = useState(getTodayIST());
  const [summary, setSummary] = useState(null);
  const [charts, setCharts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modalMode, setModalMode] = useState(null);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = { branchId: selectedBranchId, date: selectedDate };
      const [sumRes, chartRes] = await Promise.all([
        api.get('/dashboard/summary', { params }),
        api.get('/dashboard/charts', { params }),
      ]);
      setSummary(sumRes.data.data);
      setCharts(chartRes.data.data);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load dashboard'));
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, selectedDate, toast]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const activeBranchName =
    selectedBranchId === 'ALL'
      ? `All Branches (${branches.length})`
      : branches.find((b) => b._id === selectedBranchId)?.branchName || 'Branch';

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Financial Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {activeBranchName} • FY {summary?.financialYear || '-'} • Date:{' '}
            {formatDateDisplay(selectedDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="input-field w-auto py-1.5"
          />
          <button onClick={() => setModalMode('CREDIT')} className="btn-credit">
            <FiPlusCircle className="w-4 h-4" />
            Quick Credit
          </button>
          <button onClick={() => setModalMode('DEBIT')} className="btn-debit">
            <FiMinusCircle className="w-4 h-4" />
            Quick Debit
          </button>
        </div>
      </div>

      {loading || !summary ? (
        <LoadingSpinner label="Loading financial metrics..." />
      ) : (
        <>
          {/* 8 Required Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              title="Today's Opening Balance"
              value={formatINR(summary.today.openingBalance)}
              subtitle={`As of ${formatDateDisplay(summary.date)}`}
              icon={FiDollarSign}
              tone="navy"
            />
            <StatCard
              title="Today's Credit"
              value={formatINR(summary.today.totalCredit)}
              subtitle={`${summary.today.transactionCount} posted txn(s) today`}
              icon={FiArrowDownLeft}
              tone="credit"
            />
            <StatCard
              title="Today's Debit"
              value={formatINR(summary.today.totalDebit)}
              subtitle="Posted outflows today"
              icon={FiArrowUpRight}
              tone="debit"
            />
            <StatCard
              title="Today's Closing Balance"
              value={formatINR(summary.today.closingBalance)}
              subtitle="Opening + Credit - Debit"
              icon={FiTrendingUp}
              tone="navy"
            />

            <StatCard
              title="Current Month Credit"
              value={formatINR(summary.currentMonth.totalCredit)}
              subtitle={`${formatDateDisplay(summary.currentMonth.startDate)} – ${formatDateDisplay(summary.currentMonth.endDate)}`}
              icon={FiTrendingUp}
              tone="credit"
            />
            <StatCard
              title="Current Month Debit"
              value={formatINR(summary.currentMonth.totalDebit)}
              subtitle="Month-to-date debits"
              icon={FiTrendingDown}
              tone="debit"
            />
            <StatCard
              title={`FY ${summary.currentYear.financialYear} Credit`}
              value={formatINR(summary.currentYear.totalCredit)}
              subtitle="April to March cumulative"
              icon={FiArrowDownLeft}
              tone="credit"
            />
            <StatCard
              title={`FY ${summary.currentYear.financialYear} Debit`}
              value={formatINR(summary.currentYear.totalDebit)}
              subtitle="April to March cumulative"
              icon={FiArrowUpRight}
              tone="debit"
            />
          </div>

          {/* Payment-Mode Balances Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="card p-4 flex items-center justify-between border-l-4 border-l-emerald-600">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Cash Balance</p>
                <p className="text-lg font-bold text-navy-900 mt-1">
                  {formatINR(summary.today.modeBalancesRupees.cash.closing)}
                </p>
              </div>
              <FiDollarSign className="w-7 h-7 text-emerald-600/80" />
            </div>
            <div className="card p-4 flex items-center justify-between border-l-4 border-l-navy-700">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Bank Balance</p>
                <p className="text-lg font-bold text-navy-900 mt-1">
                  {formatINR(summary.today.modeBalancesRupees.bank.closing)}
                </p>
              </div>
              <FiCreditCard className="w-7 h-7 text-navy-700/80" />
            </div>
            <div className="card p-4 flex items-center justify-between border-l-4 border-l-sky-600">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">UPI Balance</p>
                <p className="text-lg font-bold text-navy-900 mt-1">
                  {formatINR(summary.today.modeBalancesRupees.upi.closing)}
                </p>
              </div>
              <FiSmartphone className="w-7 h-7 text-sky-600/80" />
            </div>
          </div>

          {/* Charts Row 1 */}
          {charts && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <div className="card p-5">
                <h3 className="text-base font-bold text-navy-900 mb-1">Daily Credit vs Debit (Last 14 Days)</h3>
                <p className="text-xs text-slate-500 mb-4">Cashflow trend across selected branch scope</p>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={charts.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tickFormatter={formatINRCompact} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v) => formatINR(v)} />
                      <Legend />
                      <Area type="monotone" dataKey="credit" name="Credit" stroke="#15803d" fill="#dcfce7" strokeWidth={2} />
                      <Area type="monotone" dataKey="debit" name="Debit" stroke="#dc2626" fill="#fee2e2" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="card p-5">
                <h3 className="text-base font-bold text-navy-900 mb-1">
                  Yearly Financial Summary (FY {summary.financialYear})
                </h3>
                <p className="text-xs text-slate-500 mb-4">Month-by-month April to March comparison</p>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.yearlyMonthlySeries}>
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
            </div>
          )}

          {/* Charts Row 2 */}
          {charts && (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className="card p-5">
                <h3 className="text-base font-bold text-navy-900 mb-1">Monthly Daily Summary</h3>
                <p className="text-xs text-slate-500 mb-4">Current month day-wise activity</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.monthlyDailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                      <YAxis tickFormatter={formatINRCompact} tick={{ fontSize: 10 }} />
                      <Tooltip formatter={(v) => formatINR(v)} />
                      <Bar dataKey="credit" name="Credit" fill="#16a34a" />
                      <Bar dataKey="debit" name="Debit" fill="#ef4444" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="card p-5">
                <h3 className="text-base font-bold text-navy-900 mb-1">Branch-wise Comparison</h3>
                <p className="text-xs text-slate-500 mb-4">Current month Credit vs Debit</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.branchComparison}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="branchCode" tick={{ fontSize: 11 }} />
                      <YAxis tickFormatter={formatINRCompact} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v) => formatINR(v)} />
                      <Legend />
                      <Bar dataKey="credit" name="Credit" fill="#0f2942" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="debit" name="Debit" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="card p-5">
                <h3 className="text-base font-bold text-navy-900 mb-1">Payment Mode Distribution</h3>
                <p className="text-xs text-slate-500 mb-4">Current month transaction volume</p>
                <div className="h-64">
                  {charts.paymentModeDistribution.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-slate-400">
                      No transactions in this month
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={charts.paymentModeDistribution}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={48}
                          outerRadius={80}
                          paddingAngle={2}
                        >
                          {charts.paymentModeDistribution.map((_entry, idx) => (
                            <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v) => formatINR(v)} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Recent Transactions Table */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-navy-900">Recent Transactions</h3>
                <p className="text-xs text-slate-500">Latest posted, pending, and reversal entries</p>
              </div>
              <Link
                to="/transactions"
                className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:text-navy-900"
              >
                View All <FiArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Transaction No</th>
                    <th className="px-4 py-3 text-left">Branch</th>
                    <th className="px-4 py-3 text-left">Category</th>
                    <th className="px-4 py-3 text-left">Description</th>
                    <th className="px-4 py-3 text-left">Mode</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.recentTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        No transactions recorded yet. Use Quick Credit or Quick Debit to get started.
                      </td>
                    </tr>
                  ) : (
                    summary.recentTransactions.map((tx) => (
                      <tr key={tx._id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                          {formatDateDisplay(tx.businessDate)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-mono text-xs font-semibold text-navy-800">
                          {tx.transactionNumber}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                          {tx.branchId?.branchCode || '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-700">{tx.categoryName}</td>
                        <td className="px-4 py-3 max-w-xs truncate text-slate-700">{tx.description}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600">{tx.paymentMode}</td>
                        <td
                          className={`px-4 py-3 whitespace-nowrap text-right font-bold ${
                            tx.transactionType === 'CREDIT' ? 'text-credit-700' : 'text-debit-600'
                          }`}
                        >
                          {tx.transactionType === 'CREDIT' ? '+' : '-'} {formatINR(tx.amount)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <StatusBadge status={tx.status} />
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

      <TransactionFormModal
        open={Boolean(modalMode)}
        mode={modalMode || 'CREDIT'}
        defaultBranchId={selectedBranchId}
        onClose={() => setModalMode(null)}
        onSuccess={fetchDashboard}
      />
    </div>
  );
}
