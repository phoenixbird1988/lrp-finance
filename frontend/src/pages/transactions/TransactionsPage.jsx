import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
} from '@tanstack/react-table';
import {
  FiSearch,
  FiPlusCircle,
  FiMinusCircle,
  FiEye,
  FiEdit2,
  FiRotateCcw,
  FiCheck,
  FiChevronLeft,
  FiChevronRight,
  FiClock,
  FiPaperclip,
} from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDebounce } from '../../hooks/useDebounce';
import api, { extractErrorMessage } from '../../services/api';
import { formatINR, formatDateDisplay, formatDateTime } from '../../utils/formatters';
import { Modal, StatusBadge, LoadingSpinner, EmptyState } from '../../components/UI';
import TransactionFormModal from './TransactionFormModal';

export default function TransactionsPage() {
  const { selectedBranchId, categories, paymentModes, hasPermission } = useAuth();
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  // Modals
  const [formModal, setFormModal] = useState({ open: false, mode: 'CREDIT', tx: null });
  const [detailModal, setDetailModal] = useState({ open: false, tx: null, auditLogs: [] });
  const [reverseModal, setReverseModal] = useState({ open: false, tx: null, reason: '', loading: false });

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        branchId: selectedBranchId,
        page,
        limit: 20,
        sortBy,
        sortOrder,
      };
      if (debouncedSearch) params.search = debouncedSearch;
      if (typeFilter !== 'ALL') params.type = typeFilter;
      if (categoryFilter !== 'ALL') params.categoryId = categoryFilter;
      if (modeFilter !== 'ALL') params.paymentMode = modeFilter;
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await api.get('/transactions', { params });
      setItems(res.data.data.items || []);
      setPagination(res.data.data.pagination || { page: 1, limit: 20, total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to fetch transactions'));
    } finally {
      setLoading(false);
    }
  }, [
    selectedBranchId,
    page,
    sortBy,
    sortOrder,
    debouncedSearch,
    typeFilter,
    categoryFilter,
    modeFilter,
    statusFilter,
    startDate,
    endDate,
    toast,
  ]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const openDetails = async (tx) => {
    try {
      const res = await api.get(`/transactions/${tx._id}`);
      setDetailModal({
        open: true,
        tx: res.data.data.transaction,
        auditLogs: res.data.data.auditLogs || [],
      });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load transaction details'));
    }
  };

  const handleApprove = async (tx) => {
    try {
      await api.post(`/transactions/${tx._id}/approve`);
      toast.success('Transaction approved and posted.');
      fetchTransactions();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Approval failed'));
    }
  };

  const handleReverseConfirm = async () => {
    if (!reverseModal.reason || reverseModal.reason.trim().length < 3) {
      toast.error('Please enter a reversal reason (minimum 3 characters).');
      return;
    }
    setReverseModal((prev) => ({ ...prev, loading: true }));
    try {
      await api.post(`/transactions/${reverseModal.tx._id}/reverse`, {
        reason: reverseModal.reason.trim(),
      });
      toast.success('Transaction reversed with auditable reversal record.');
      setReverseModal({ open: false, tx: null, reason: '', loading: false });
      fetchTransactions();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to reverse transaction'));
      setReverseModal((prev) => ({ ...prev, loading: false }));
    }
  };

  const columns = useMemo(
    () => [
      {
        header: 'Date',
        accessorKey: 'businessDate',
        cell: (info) => (
          <span className="whitespace-nowrap text-slate-600">{formatDateDisplay(info.getValue())}</span>
        ),
      },
      {
        header: 'Transaction No',
        accessorKey: 'transactionNumber',
        cell: (info) => (
          <span className="font-mono text-xs font-semibold text-navy-800 whitespace-nowrap">
            {info.getValue()}
          </span>
        ),
      },
      {
        header: 'Branch',
        cell: ({ row }) => (
          <span className="font-medium text-slate-700 whitespace-nowrap">
            {row.original.branchId?.branchCode || '-'}
          </span>
        ),
      },
      {
        header: 'Type',
        accessorKey: 'transactionType',
        cell: (info) => <StatusBadge status={info.getValue()} />,
      },
      {
        header: 'Category',
        accessorKey: 'categoryName',
        cell: (info) => <span className="whitespace-nowrap text-slate-700">{info.getValue()}</span>,
      },
      {
        header: 'Description',
        accessorKey: 'description',
        cell: ({ row }) => (
          <div className="max-w-[230px] truncate text-slate-700" title={row.original.description}>
            {row.original.description}
          </div>
        ),
      },
      {
        header: 'Mode',
        accessorKey: 'paymentMode',
        cell: (info) => <span className="whitespace-nowrap text-slate-600">{info.getValue()}</span>,
      },
      {
        header: 'Amount',
        accessorKey: 'amount',
        cell: ({ row }) => {
          const isCredit = row.original.transactionType === 'CREDIT';
          return (
            <div
              className={`text-right font-bold whitespace-nowrap ${
                row.original.status === 'REVERSED'
                  ? 'line-through text-slate-400'
                  : isCredit
                  ? 'text-credit-700'
                  : 'text-debit-600'
              }`}
            >
              {isCredit ? '+' : '-'} {formatINR(row.original.amount)}
            </div>
          );
        },
      },
      {
        header: 'Status',
        accessorKey: 'status',
        cell: (info) => <StatusBadge status={info.getValue()} />,
      },
      {
        header: 'Actions',
        cell: ({ row }) => {
          const tx = row.original;
          const canEdit = !tx.isReversal && tx.status !== 'REVERSED';
          const canReverse = tx.status === 'POSTED' && !tx.isReversal && hasPermission('canReverseTransactions');
          const canApprove = tx.status === 'PENDING_APPROVAL' && hasPermission('canApproveTransactions');

          return (
            <div className="flex items-center justify-end gap-1">
              <button
                onClick={() => openDetails(tx)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-navy-50 hover:text-navy-800"
                title="View Details & Audit History"
              >
                <FiEye className="w-4 h-4" />
              </button>
              {canApprove && (
                <button
                  onClick={() => handleApprove(tx)}
                  className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                  title="Approve Transaction"
                >
                  <FiCheck className="w-4 h-4" />
                </button>
              )}
              {canEdit && (
                <button
                  onClick={() => setFormModal({ open: true, mode: tx.transactionType, tx })}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                  title="Edit Transaction"
                >
                  <FiEdit2 className="w-4 h-4" />
                </button>
              )}
              {canReverse && (
                <button
                  onClick={() => setReverseModal({ open: true, tx, reason: '', loading: false })}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                  title="Reverse Transaction"
                >
                  <FiRotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>
          );
        },
      },
    ],
    [hasPermission]
  );

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('ALL');
    setCategoryFilter('ALL');
    setModeFilter('ALL');
    setStatusFilter('ALL');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Transactions Ledger</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Search, filter, audit, edit eligible entries, or reverse posted transactions
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setFormModal({ open: true, mode: 'CREDIT', tx: null })}
            className="btn-credit"
          >
            <FiPlusCircle className="w-4 h-4" />
            Credit Entry
          </button>
          <button
            onClick={() => setFormModal({ open: true, mode: 'DEBIT', tx: null })}
            className="btn-debit"
          >
            <FiMinusCircle className="w-4 h-4" />
            Debit Entry
          </button>
        </div>
      </div>

      {/* Filters Card */}
      <div className="card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <FiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search txn no, description, ref..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="input-field pl-9"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="ALL">All Types (Credit & Debit)</option>
            <option value="CREDIT">Credit Only</option>
            <option value="DEBIT">Debit Only</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name} ({c.type})
              </option>
            ))}
          </select>

          <select
            value={modeFilter}
            onChange={(e) => {
              setModeFilter(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="ALL">All Payment Modes</option>
            {paymentModes.map((m) => (
              <option key={m._id} value={m.name}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="ALL">All Statuses</option>
            <option value="POSTED">Posted</option>
            <option value="PENDING_APPROVAL">Pending Approval</option>
            <option value="REVERSED">Reversed</option>
            <option value="REVERSAL_ENTRY">Reversal Record</option>
          </select>

          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="input-field"
            title="Start Date"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="input-field"
            title="End Date"
          />

          <div className="flex gap-2">
            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [f, o] = e.target.value.split(':');
                setSortBy(f);
                setSortOrder(o);
              }}
              className="input-field"
            >
              <option value="date:desc">Newest Date</option>
              <option value="date:asc">Oldest Date</option>
              <option value="amount:desc">Highest Amount</option>
              <option value="amount:asc">Lowest Amount</option>
            </select>
            <button onClick={resetFilters} className="btn-secondary shrink-0 px-3">
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading transactions..." />
        ) : items.length === 0 ? (
          <EmptyState
            icon={FiSearch}
            title="No transactions found"
            description="Adjust your filters or add a new Credit / Debit transaction."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((header) => (
                        <th
                          key={header.id}
                          className={`px-4 py-3 ${
                            header.column.columnDef.header === 'Amount' ||
                            header.column.columnDef.header === 'Actions'
                              ? 'text-right'
                              : 'text-left'
                          }`}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {table.getRowModel().rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-4 py-3">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-sm text-slate-600">
              <span>
                Showing page <strong>{pagination.page}</strong> of{' '}
                <strong>{Math.max(1, pagination.totalPages)}</strong> ({pagination.total} total)
              </span>
              <div className="flex items-center gap-2">
                <button
                  className="btn-secondary px-3 py-1.5"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <FiChevronLeft className="w-4 h-4" /> Prev
                </button>
                <button
                  className="btn-secondary px-3 py-1.5"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next <FiChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      <TransactionFormModal
        open={formModal.open}
        mode={formModal.mode}
        initialTransaction={formModal.tx}
        defaultBranchId={selectedBranchId}
        onClose={() => setFormModal({ open: false, mode: 'CREDIT', tx: null })}
        onSuccess={fetchTransactions}
      />

      {/* Transaction Details & Audit History Modal */}
      <Modal
        open={detailModal.open}
        onClose={() => setDetailModal({ open: false, tx: null, auditLogs: [] })}
        title="Transaction Details & Audit Trail"
        subtitle={detailModal.tx?.transactionNumber}
        size="lg"
      >
        {detailModal.tx && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-slate-50 rounded-xl p-4 border border-slate-200 text-sm">
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Amount</p>
                <p
                  className={`text-lg font-bold mt-0.5 ${
                    detailModal.tx.transactionType === 'CREDIT' ? 'text-credit-700' : 'text-debit-600'
                  }`}
                >
                  {formatINR(detailModal.tx.amount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Type & Status</p>
                <div className="flex gap-1.5 mt-1">
                  <StatusBadge status={detailModal.tx.transactionType} />
                  <StatusBadge status={detailModal.tx.status} />
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Business Date</p>
                <p className="font-semibold text-navy-900 mt-0.5">
                  {formatDateDisplay(detailModal.tx.businessDate)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Branch</p>
                <p className="font-medium text-slate-800 mt-0.5">
                  {detailModal.tx.branchId?.branchCode} — {detailModal.tx.branchId?.branchName}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Category</p>
                <p className="font-medium text-slate-800 mt-0.5">{detailModal.tx.categoryName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Payment Mode</p>
                <p className="font-medium text-slate-800 mt-0.5">
                  {detailModal.tx.paymentMode} ({detailModal.tx.balanceBucket})
                </p>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <p className="text-xs text-slate-500 uppercase font-semibold">Description</p>
                <p className="text-slate-800 mt-0.5">{detailModal.tx.description}</p>
              </div>
              {detailModal.tx.referenceNumber && (
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Reference No</p>
                  <p className="text-slate-800 mt-0.5">{detailModal.tx.referenceNumber}</p>
                </div>
              )}
              {detailModal.tx.remarks && (
                <div className="col-span-2">
                  <p className="text-xs text-slate-500 uppercase font-semibold">Remarks</p>
                  <p className="text-slate-800 mt-0.5">{detailModal.tx.remarks}</p>
                </div>
              )}
              {detailModal.tx.reversalReason && (
                <div className="col-span-2 sm:col-span-3 bg-red-50 border border-red-200 rounded-lg p-3">
                  <p className="text-xs font-semibold text-red-800 uppercase">Reversal Reason</p>
                  <p className="text-sm text-red-900 mt-0.5">{detailModal.tx.reversalReason}</p>
                  {detailModal.tx.reversalTransactionId && (
                    <p className="text-xs text-red-700 mt-1">
                      Reversal Ref: {detailModal.tx.reversalTransactionId.transactionNumber}
                    </p>
                  )}
                </div>
              )}
              {detailModal.tx.attachment && detailModal.tx.attachment.url && (
                <div className="col-span-2 sm:col-span-3">
                  <a
                    href={detailModal.tx.attachment.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-navy-700 hover:underline"
                  >
                    <FiPaperclip className="w-4 h-4" />
                    {detailModal.tx.attachment.originalName || 'View Attachment'}
                  </a>
                </div>
              )}
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Created By</p>
                <p className="text-slate-700 mt-0.5">{detailModal.tx.createdBy?.name || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Created At</p>
                <p className="text-slate-700 mt-0.5">{formatDateTime(detailModal.tx.createdAt)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Updated At</p>
                <p className="text-slate-700 mt-0.5">{formatDateTime(detailModal.tx.updatedAt)}</p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-navy-900 flex items-center gap-2 mb-2.5">
                <FiClock className="w-4 h-4" /> Audit History ({detailModal.auditLogs.length})
              </h4>
              <div className="space-y-2">
                {detailModal.auditLogs.map((log) => (
                  <div key={log._id} className="rounded-lg border border-slate-200 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-navy-800">{log.action}</span>
                      <span className="text-slate-500">{formatDateTime(log.createdAt)}</span>
                    </div>
                    <p className="text-slate-600 mt-1">
                      By: <strong>{log.performedBy?.name || 'System'}</strong> ({log.performedBy?.role || '-'})
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Reverse Transaction Modal */}
      <Modal
        open={reverseModal.open}
        onClose={() => setReverseModal({ open: false, tx: null, reason: '', loading: false })}
        title="Reverse Posted Transaction"
        subtitle={reverseModal.tx ? `${reverseModal.tx.transactionNumber} — ${formatINR(reverseModal.tx.amount)}` : ''}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Posted financial transactions are never permanently deleted. Reversing marks the original
            entry as <strong>REVERSED</strong>, excludes it from balance totals, and creates a linked
            auditable reversal record.
          </p>
          <div>
            <label className="label">Reversal Reason *</label>
            <textarea
              rows={3}
              placeholder="Explain why this transaction is being reversed..."
              value={reverseModal.reason}
              onChange={(e) => setReverseModal((prev) => ({ ...prev, reason: e.target.value }))}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              className="btn-secondary"
              onClick={() => setReverseModal({ open: false, tx: null, reason: '', loading: false })}
            >
              Cancel
            </button>
            <button
              className="btn-debit"
              disabled={reverseModal.loading}
              onClick={handleReverseConfirm}
            >
              {reverseModal.loading ? 'Reversing...' : 'Confirm Reversal'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
