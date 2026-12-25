import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  FiHome,
  FiRepeat,
  FiGitBranch,
  FiBarChart2,
  FiCalendar,
  FiTrendingUp,
  FiSliders,
  FiLock,
  FiUsers,
  FiTag,
  FiSettings,
  FiLogOut,
  FiMenu,
  FiX,
  FiLayers,
} from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';

export default function MainLayout() {
  const { user, branches, selectedBranchId, setSelectedBranchId, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const navGroups = [
    {
      label: 'Operations',
      items: [
        { to: '/dashboard', icon: FiHome, label: 'Dashboard' },
        { to: '/transactions', icon: FiRepeat, label: 'Transactions' },
        { to: '/balances', icon: FiLayers, label: 'Balances & Adj.' },
        { to: '/day-closing', icon: FiLock, label: 'Day Closing' },
      ],
    },
    {
      label: 'Financial Reports',
      items: [
        { to: '/reports/daily', icon: FiCalendar, label: 'Daily Report' },
        { to: '/reports/monthly', icon: FiBarChart2, label: 'Monthly Report' },
        { to: '/reports/yearly', icon: FiTrendingUp, label: 'Yearly Report (FY)' },
        { to: '/reports/custom', icon: FiSliders, label: 'Custom Report' },
      ],
    },
    {
      label: 'Administration',
      items: [
        { to: '/branches', icon: FiGitBranch, label: 'Branches' },
        ...(user && user.role === 'ADMIN'
          ? [
              { to: '/users', icon: FiUsers, label: 'Users & Roles' },
              { to: '/categories', icon: FiTag, label: 'Categories & Modes' },
              { to: '/settings', icon: FiSettings, label: 'Settings & Audit' },
            ]
          : []),
      ],
    },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-slate-100">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-30 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-navy-900 text-slate-100 flex flex-col transition-transform duration-200 lg:translate-x-0 lg:static lg:inset-auto no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-navy-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center font-extrabold text-navy-950 text-sm">
              BA
            </div>
            <div className="leading-tight">
              <p className="font-bold text-sm tracking-tight text-white">BranchAccounts</p>
              <p className="text-[10px] text-navy-300 uppercase tracking-wider">Finance Ledger</p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-navy-300 hover:text-white"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-navy-400">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-navy-700 text-white shadow-sm'
                            : 'text-navy-200 hover:bg-navy-800 hover:text-white'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-navy-800">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-navy-700 flex items-center justify-center text-sm font-bold text-white shrink-0">
              {user && user.name ? user.name.charAt(0).toUpperCase() : 'U'}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{user && user.name}</p>
              <p className="text-[11px] text-navy-300 truncate">
                {user && String(user.role).replace(/_/g, ' ')}
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-navy-800 hover:bg-red-600 text-navy-100 hover:text-white text-xs font-semibold transition-colors"
          >
            <FiLogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <FiMenu className="w-5 h-5" />
            </button>
            <div className="hidden sm:block">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Timezone: Asia/Kolkata (IST)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="global-branch-select" className="text-xs font-semibold text-slate-500 hidden sm:inline">
                Branch:
              </label>
              <select
                id="global-branch-select"
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-medium text-navy-900 focus:border-navy-600 focus:outline-none focus:ring-1 focus:ring-navy-600 max-w-[220px]"
              >
                {(user?.role === 'ADMIN' || branches.length > 1) && (
                  <option value="ALL">All Authorized Branches</option>
                )}
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.branchCode} — {b.branchName}
                  </option>
                ))}
              </select>
            </div>
            <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-navy-50 text-navy-800 border border-navy-200">
              {user && String(user.role).replace(/_/g, ' ')}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
