import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import MainLayout from '../layouts/MainLayout';
import { LoadingSpinner } from '../components/UI';

import LoginPage from '../pages/auth/LoginPage';
import DashboardPage from '../pages/dashboard/DashboardPage';
import BranchesPage from '../pages/branches/BranchesPage';
import TransactionsPage from '../pages/transactions/TransactionsPage';
import DayClosingPage from '../pages/transactions/DayClosingPage';
import BalanceAdjustmentsPage from '../pages/transactions/BalanceAdjustmentsPage';
import DailyReportPage from '../pages/reports/DailyReportPage';
import MonthlyReportPage from '../pages/reports/MonthlyReportPage';
import YearlyReportPage from '../pages/reports/YearlyReportPage';
import CustomReportPage from '../pages/reports/CustomReportPage';
import UsersPage from '../pages/users/UsersPage';
import CategoriesPage from '../pages/categories/CategoriesPage';
import SettingsPage from '../pages/settings/SettingsPage';

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <LoadingSpinner label="Verifying session..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function AppRoutes() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="transactions" element={<TransactionsPage />} />
        <Route path="balances" element={<BalanceAdjustmentsPage />} />
        <Route path="day-closing" element={<DayClosingPage />} />
        <Route path="branches" element={<BranchesPage />} />
        <Route path="reports/daily" element={<DailyReportPage />} />
        <Route path="reports/monthly" element={<MonthlyReportPage />} />
        <Route path="reports/yearly" element={<YearlyReportPage />} />
        <Route path="reports/custom" element={<CustomReportPage />} />
        <Route
          path="users"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <UsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="categories"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <CategoriesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="settings"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}
