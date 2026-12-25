import React, { useState } from 'react';
import { FiDownload, FiFileText, FiPrinter } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { downloadExportFile, extractErrorMessage } from '../services/api';

export default function ReportExportBar({ reportType, params }) {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState('');

  const canExport = hasPermission('canExportReports');

  const handleExport = async (format) => {
    setBusy(format);
    try {
      const ext = format === 'excel' ? 'xlsx' : format;
      await downloadExportFile(
        `/reports/export/${format}`,
        { ...params, reportType },
        `report-${reportType.toLowerCase()}.${ext}`
      );
      toast.success(`${format.toUpperCase()} report downloaded.`);
    } catch (err) {
      toast.error(extractErrorMessage(err, `Failed to export ${format.toUpperCase()}`));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 no-print">
      {canExport && (
        <>
          <button
            onClick={() => handleExport('excel')}
            disabled={Boolean(busy)}
            className="btn-secondary text-xs py-1.5 px-3 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
          >
            <FiDownload className="w-3.5 h-3.5" />
            {busy === 'excel' ? 'Exporting...' : 'Excel'}
          </button>
          <button
            onClick={() => handleExport('pdf')}
            disabled={Boolean(busy)}
            className="btn-secondary text-xs py-1.5 px-3 text-red-700 border-red-200 hover:bg-red-50"
          >
            <FiFileText className="w-3.5 h-3.5" />
            {busy === 'pdf' ? 'Exporting...' : 'PDF'}
          </button>
          <button
            onClick={() => handleExport('csv')}
            disabled={Boolean(busy)}
            className="btn-secondary text-xs py-1.5 px-3"
          >
            <FiDownload className="w-3.5 h-3.5" />
            {busy === 'csv' ? 'Exporting...' : 'CSV'}
          </button>
        </>
      )}
      <button onClick={() => window.print()} className="btn-primary text-xs py-1.5 px-3">
        <FiPrinter className="w-3.5 h-3.5" /> Print
      </button>
    </div>
  );
}
