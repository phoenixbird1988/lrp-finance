import React from 'react';
import { FiX } from 'react-icons/fi';

export function Modal({ open, onClose, title, subtitle, children, size = 'md' }) {
  if (!open) return null;
  const sizeClass =
    size === 'xl'
      ? 'max-w-4xl'
      : size === 'lg'
      ? 'max-w-2xl'
      : size === 'sm'
      ? 'max-w-md'
      : 'max-w-lg';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto no-print">
      <div className={`w-full ${sizeClass} bg-white rounded-2xl shadow-2xl border border-slate-200 my-auto`}>
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-bold text-navy-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            aria-label="Close modal"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmModal({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', danger = false, loading = false }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <p className="text-sm text-slate-600 mb-6">{message}</p>
      <div className="flex justify-end gap-3">
        <button onClick={onClose} className="btn-secondary" disabled={loading}>
          Cancel
        </button>
        <button
          onClick={onConfirm}
          className={danger ? 'btn-debit' : 'btn-primary'}
          disabled={loading}
        >
          {loading ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function StatusBadge({ status }) {
  const styles = {
    ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    POSTED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    APPROVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    INACTIVE: 'bg-slate-100 text-slate-600 border-slate-200',
    PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
    PENDING_APPROVAL: 'bg-amber-100 text-amber-800 border-amber-200',
    SUBMITTED: 'bg-sky-100 text-sky-800 border-sky-200',
    REVERSED: 'bg-red-100 text-red-800 border-red-200',
    REJECTED: 'bg-red-100 text-red-800 border-red-200',
    REVERSAL_ENTRY: 'bg-purple-100 text-purple-800 border-purple-200',
    REOPENED: 'bg-orange-100 text-orange-800 border-orange-200',
    CREDIT: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    DEBIT: 'bg-red-100 text-red-800 border-red-200',
  };
  const label = String(status || '').replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
        styles[status] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {label}
    </span>
  );
}

export function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-slate-500">
      <div className="w-8 h-8 border-4 border-navy-200 border-t-navy-800 rounded-full animate-spin mb-3" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
      {Icon && (
        <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-3 text-slate-400">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <h4 className="text-base font-semibold text-slate-800">{title}</h4>
      {description && <p className="text-sm text-slate-500 mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function StatCard({ title, value, subtitle, icon: Icon, tone = 'navy' }) {
  const toneClasses = {
    navy: { bg: 'bg-navy-50 text-navy-800', val: 'text-navy-900' },
    credit: { bg: 'bg-emerald-50 text-credit-700', val: 'text-credit-700' },
    debit: { bg: 'bg-red-50 text-debit-600', val: 'text-debit-600' },
    amber: { bg: 'bg-amber-50 text-amber-700', val: 'text-amber-700' },
  };
  const cls = toneClasses[tone] || toneClasses.navy;
  return (
    <div className="card p-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 truncate">{title}</p>
        <p className={`text-xl font-bold mt-1.5 tracking-tight truncate ${cls.val}`}>{value}</p>
        {subtitle && <p className="text-xs text-slate-500 mt-1 truncate">{subtitle}</p>}
      </div>
      {Icon && (
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${cls.bg}`}>
          <Icon className="w-5 h-5" />
        </div>
      )}
    </div>
  );
}
