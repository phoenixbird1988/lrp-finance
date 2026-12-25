import React, { useEffect, useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Modal } from '../../components/UI';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { extractErrorMessage } from '../../services/api';
import { getTodayIST, generateIdempotencyKey } from '../../utils/formatters';

export default function TransactionFormModal({
  open,
  onClose,
  mode = 'CREDIT', // 'CREDIT' | 'DEBIT'
  initialTransaction = null,
  defaultBranchId = '',
  onSuccess,
}) {
  const { branches, categories, paymentModes } = useAuth();
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [file, setFile] = useState(null);

  const isEdit = Boolean(initialTransaction);
  const txType = isEdit ? initialTransaction.transactionType : mode;
  const activeBranches = useMemo(() => branches.filter((b) => b.status === 'ACTIVE'), [branches]);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === txType && c.status === 'ACTIVE'),
    [categories, txType]
  );
  const activeModes = useMemo(
    () => paymentModes.filter((m) => m.status === 'ACTIVE'),
    [paymentModes]
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm();

  useEffect(() => {
    if (open) {
      setIdempotencyKey(generateIdempotencyKey());
      setFile(null);
      if (initialTransaction) {
        reset({
          branchId: initialTransaction.branchId?._id || initialTransaction.branchId || '',
          transactionDate: initialTransaction.businessDate || getTodayIST(),
          categoryId: initialTransaction.categoryId?._id || initialTransaction.categoryId || '',
          description: initialTransaction.description || '',
          amount: initialTransaction.amount || '',
          paymentMode: initialTransaction.paymentMode || 'Cash',
          referenceNumber: initialTransaction.referenceNumber || '',
          remarks: initialTransaction.remarks || '',
        });
      } else {
        const fallbackBranch =
          defaultBranchId && defaultBranchId !== 'ALL'
            ? defaultBranchId
            : activeBranches[0]?._id || '';
        reset({
          branchId: fallbackBranch,
          transactionDate: getTodayIST(),
          categoryId: filteredCategories[0]?._id || '',
          description: '',
          amount: '',
          paymentMode: activeModes[0]?.name || 'Cash',
          referenceNumber: '',
          remarks: '',
        });
      }
    }
  }, [open, initialTransaction, mode, defaultBranchId, reset, activeBranches, filteredCategories, activeModes]);

  const onSubmit = async (values) => {
    setSubmitting(true);
    try {
      if (isEdit) {
        await api.put(`/transactions/${initialTransaction._id}`, {
          transactionDate: values.transactionDate,
          categoryId: values.categoryId,
          description: values.description,
          amount: values.amount,
          paymentMode: values.paymentMode,
          referenceNumber: values.referenceNumber || '',
          remarks: values.remarks || '',
        });
        toast.success('Transaction updated successfully.');
      } else {
        const formData = new FormData();
        formData.append('branchId', values.branchId);
        formData.append('transactionDate', values.transactionDate);
        formData.append('transactionType', txType);
        formData.append('categoryId', values.categoryId);
        formData.append('description', values.description);
        formData.append('amount', values.amount);
        formData.append('paymentMode', values.paymentMode);
        formData.append('referenceNumber', values.referenceNumber || '');
        formData.append('remarks', values.remarks || '');
        formData.append('idempotencyKey', idempotencyKey);
        if (file) formData.append('attachment', file);

        const res = await api.post('/transactions', formData, {
          headers: {
            'Content-Type': 'multipart/form-data',
            'x-idempotency-key': idempotencyKey,
          },
        });
        toast.success(res.data.message || `${txType} entry saved!`);
      }
      onSuccess && onSuccess();
      onClose();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save transaction'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isEdit
          ? `Edit ${txType === 'CREDIT' ? 'Credit' : 'Debit'} Transaction`
          : txType === 'CREDIT'
          ? 'New Credit Entry (Money In)'
          : 'New Debit Entry (Money Out)'
      }
      subtitle={
        isEdit
          ? `Transaction No: ${initialTransaction.transactionNumber}`
          : txType === 'CREDIT'
          ? 'Record sales, customer payments, deposits, or incoming transfers'
          : 'Record expenses, salaries, rent, purchases, or withdrawals'
      }
      size="lg"
    >
      <div
        className={`mb-4 rounded-lg px-3.5 py-2 text-xs font-semibold border ${
          txType === 'CREDIT'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-red-50 text-red-800 border-red-200'
        }`}
      >
        Transaction Type: {txType} {txType === 'CREDIT' ? '(Increases Branch Balance)' : '(Decreases Branch Balance)'}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Branch *</label>
          <select
            className="input-field"
            disabled={isEdit}
            {...register('branchId', { required: 'Branch is required' })}
          >
            <option value="">Select branch</option>
            {activeBranches.map((b) => (
              <option key={b._id} value={b._id}>
                {b.branchCode} — {b.branchName}
              </option>
            ))}
          </select>
          {errors.branchId && <p className="text-xs text-red-600 mt-1">{errors.branchId.message}</p>}
        </div>

        <div>
          <label className="label">Transaction Date *</label>
          <input
            type="date"
            className="input-field"
            {...register('transactionDate', { required: 'Date is required' })}
          />
          {errors.transactionDate && (
            <p className="text-xs text-red-600 mt-1">{errors.transactionDate.message}</p>
          )}
        </div>

        <div>
          <label className="label">{txType === 'CREDIT' ? 'Credit Category *' : 'Debit Category *'}</label>
          <select
            className="input-field"
            {...register('categoryId', { required: 'Category is required' })}
          >
            <option value="">Select category</option>
            {filteredCategories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
          {errors.categoryId && <p className="text-xs text-red-600 mt-1">{errors.categoryId.message}</p>}
        </div>

        <div>
          <label className="label">Amount (₹) *</label>
          <input
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            className="input-field font-semibold"
            {...register('amount', {
              required: 'Amount is required',
              validate: (v) => {
                const s = String(v).trim().replace(/,/g, '');
                if (!/^\d+(\.\d{1,2})?$/.test(s)) return 'Enter valid amount (up to 2 decimals)';
                if (parseFloat(s) <= 0) return 'Amount must be greater than zero';
                return true;
              },
            })}
          />
          {errors.amount && <p className="text-xs text-red-600 mt-1">{errors.amount.message}</p>}
        </div>

        <div>
          <label className="label">Payment Mode *</label>
          <select
            className="input-field"
            {...register('paymentMode', { required: 'Payment mode is required' })}
          >
            {activeModes.map((m) => (
              <option key={m._id} value={m.name}>
                {m.name} ({m.bucket})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Reference Number</label>
          <input
            type="text"
            placeholder="UTR / Cheque / Receipt No."
            className="input-field"
            {...register('referenceNumber')}
          />
        </div>

        <div className="sm:col-span-2">
          <label className="label">Description *</label>
          <input
            type="text"
            placeholder={
              txType === 'CREDIT'
                ? 'e.g., Retail counter sales or Customer invoice #1024'
                : 'e.g., Office electricity bill or Staff salary advance'
            }
            className="input-field"
            {...register('description', {
              required: 'Description is required',
              minLength: { value: 2, message: 'Enter at least 2 characters' },
            })}
          />
          {errors.description && <p className="text-xs text-red-600 mt-1">{errors.description.message}</p>}
        </div>

        <div className="sm:col-span-2">
          <label className="label">Remarks</label>
          <textarea
            rows={2}
            placeholder="Optional notes or reconciliation details..."
            className="input-field"
            {...register('remarks')}
          />
        </div>

        {!isEdit && (
          <div className="sm:col-span-2">
            <label className="label">Attachment (Optional — JPG, PNG, PDF, max 5MB)</label>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-navy-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-navy-800 hover:file:bg-navy-100"
            />
          </div>
        )}

        <div className="sm:col-span-2 flex justify-end gap-3 pt-3 border-t border-slate-200">
          <button type="button" onClick={onClose} className="btn-secondary" disabled={submitting}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={txType === 'CREDIT' ? 'btn-credit' : 'btn-debit'}
          >
            {submitting
              ? 'Saving...'
              : isEdit
              ? 'Update Transaction'
              : txType === 'CREDIT'
              ? 'Post Credit Entry'
              : 'Post Debit Entry'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
