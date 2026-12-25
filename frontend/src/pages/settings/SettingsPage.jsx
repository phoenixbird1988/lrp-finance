import React, { useEffect, useState, useCallback } from 'react';
import { FiSave, FiShield, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { useToast } from '../../context/ToastContext';
import api, { extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';
import { LoadingSpinner } from '../../components/UI';

export default function SettingsPage() {
  const toast = useToast();
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);

  const [logs, setLogs] = useState([]);
  const [entityType, setEntityType] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const loadSettings = useCallback(async () => {
    try {
      const res = await api.get('/settings');
      setSettings(res.data.data);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load settings'));
    }
  }, [toast]);

  const loadAuditLogs = useCallback(async () => {
    try {
      const res = await api.get('/audit-logs', {
        params: { entityType, page, limit: 20 },
      });
      setLogs(res.data.data.items || []);
      setPagination(res.data.data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load audit logs'));
    }
  }, [entityType, page, toast]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/settings', {
        companyName: settings.companyName,
        companyAddress: settings.companyAddress,
        contactEmail: settings.contactEmail,
        contactPhone: settings.contactPhone,
        gstNumber: settings.gstNumber,
        transactionPrefix: settings.transactionPrefix,
        allowStaffReports: settings.allowStaffReports,
        allowStaffEditBeforeClose: settings.allowStaffEditBeforeClose,
        requireApprovalForHighValue: settings.requireApprovalForHighValue || 0,
        enforceDayClosingLock: settings.enforceDayClosingLock,
      });
      setSettings(res.data.data);
      toast.success('Settings saved successfully');
      loadAuditLogs();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save settings'));
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return <LoadingSpinner label="Loading system settings..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">System Settings & Audit Logs</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure company details, financial controls, and review security audit trail
        </p>
      </div>

      {/* Settings Form */}
      <form onSubmit={handleSave} className="card p-6 space-y-5">
        <h3 className="text-base font-bold text-navy-900 border-b border-slate-200 pb-2">
          Company Profile & Financial Rules
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="label">Company Name</label>
            <input
              type="text"
              className="input-field"
              value={settings.companyName}
              onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="label">Transaction Number Prefix</label>
            <input
              type="text"
              maxLength={10}
              className="input-field uppercase"
              value={settings.transactionPrefix}
              onChange={(e) => setSettings({ ...settings, transactionPrefix: e.target.value.toUpperCase() })}
              required
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">Company Address</label>
            <input
              type="text"
              className="input-field"
              value={settings.companyAddress || ''}
              onChange={(e) => setSettings({ ...settings, companyAddress: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Contact Email</label>
            <input
              type="email"
              className="input-field"
              value={settings.contactEmail || ''}
              onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Contact Phone</label>
            <input
              type="text"
              className="input-field"
              value={settings.contactPhone || ''}
              onChange={(e) => setSettings({ ...settings, contactPhone: e.target.value })}
            />
          </div>
          <div>
            <label className="label">GST Number</label>
            <input
              type="text"
              className="input-field"
              value={settings.gstNumber || ''}
              onChange={(e) => setSettings({ ...settings, gstNumber: e.target.value })}
            />
          </div>
          <div>
            <label className="label">High-Value Approval Threshold (₹, 0 = disabled)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className="input-field"
              value={settings.requireApprovalForHighValue || 0}
              onChange={(e) => setSettings({ ...settings, requireApprovalForHighValue: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50 text-sm">
            <input
              type="checkbox"
              checked={Boolean(settings.enforceDayClosingLock)}
              onChange={(e) => setSettings({ ...settings, enforceDayClosingLock: e.target.checked })}
            />
            <span className="font-medium text-slate-700">Enforce Day Closing Lock</span>
          </label>
          <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50 text-sm">
            <input
              type="checkbox"
              checked={Boolean(settings.allowStaffReports)}
              onChange={(e) => setSettings({ ...settings, allowStaffReports: e.target.checked })}
            />
            <span className="font-medium text-slate-700">Allow Staff Report Access</span>
          </label>
          <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50 text-sm">
            <input
              type="checkbox"
              checked={Boolean(settings.allowStaffEditBeforeClose)}
              onChange={(e) => setSettings({ ...settings, allowStaffEditBeforeClose: e.target.checked })}
            />
            <span className="font-medium text-slate-700">Staff Can Edit Before Close</span>
          </label>
        </div>

        <div className="flex justify-end pt-2 border-t">
          <button type="submit" disabled={saving} className="btn-primary">
            <FiSave className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Audit Logs */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <FiShield className="w-5 h-5 text-navy-700" />
            <div>
              <h3 className="text-base font-bold text-navy-900">System Audit Logs</h3>
              <p className="text-xs text-slate-500">Immutable record of critical financial & admin actions</p>
            </div>
          </div>
          <select
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPage(1);
            }}
            className="input-field w-auto"
          >
            <option value="ALL">All Entities</option>
            <option value="TRANSACTION">Transactions</option>
            <option value="BRANCH">Branches</option>
            <option value="DAILY_CLOSING">Day Closings</option>
            <option value="OPENING_BALANCE">Balance Adjustments</option>
            <option value="USER">Users</option>
            <option value="CATEGORY">Categories</option>
            <option value="PAYMENT_MODE">Payment Modes</option>
            <option value="SETTINGS">Settings</option>
            <option value="AUTH">Auth</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Timestamp (IST)</th>
                <th className="px-4 py-3 text-left">Action</th>
                <th className="px-4 py-3 text-left">Entity</th>
                <th className="px-4 py-3 text-left">Branch</th>
                <th className="px-4 py-3 text-left">Performed By</th>
                <th className="px-4 py-3 text-left">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log._id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">
                    {formatDateTime(log.createdAt)}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-navy-800">{log.action}</td>
                  <td className="px-4 py-2.5">{log.entityType}</td>
                  <td className="px-4 py-2.5">{log.branchId?.branchCode || 'GLOBAL'}</td>
                  <td className="px-4 py-2.5">
                    {log.performedBy?.name || 'System'} ({log.performedBy?.role || '-'})
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">{log.ipAddress || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>
            Page {pagination.page} of {Math.max(1, pagination.totalPages)} ({pagination.total} logs)
          </span>
          <div className="flex gap-2">
            <button
              className="btn-secondary text-xs py-1 px-2.5"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <FiChevronLeft /> Prev
            </button>
            <button
              className="btn-secondary text-xs py-1 px-2.5"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next <FiChevronRight />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
