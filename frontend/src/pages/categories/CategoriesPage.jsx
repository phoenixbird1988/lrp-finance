import React, { useEffect, useState, useCallback } from 'react';
import { FiPlus, FiEdit2 } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { extractErrorMessage } from '../../services/api';
import { Modal, StatusBadge, LoadingSpinner } from '../../components/UI';

export default function CategoriesPage() {
  const { refreshReferenceData } = useAuth();
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [modes, setModes] = useState([]);
  const [loading, setLoading] = useState(true);

  const [catModal, setCatModal] = useState({ open: false, editing: null, name: '', type: 'CREDIT', description: '', status: 'ACTIVE' });
  const [modeModal, setModeModal] = useState({ open: false, editing: null, name: '', bucket: 'BANK', description: '', status: 'ACTIVE' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, mRes] = await Promise.all([api.get('/categories'), api.get('/payment-modes')]);
      setCategories(cRes.data.data || []);
      setModes(mRes.data.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load categories'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const saveCategory = async (e) => {
    e.preventDefault();
    try {
      if (catModal.editing) {
        await api.put(`/categories/${catModal.editing._id}`, {
          name: catModal.name,
          description: catModal.description,
          status: catModal.status,
        });
        toast.success('Category updated');
      } else {
        await api.post('/categories', {
          name: catModal.name,
          type: catModal.type,
          description: catModal.description,
          status: catModal.status,
        });
        toast.success('Category created');
      }
      setCatModal({ open: false, editing: null, name: '', type: 'CREDIT', description: '', status: 'ACTIVE' });
      await refreshReferenceData();
      loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save category'));
    }
  };

  const saveMode = async (e) => {
    e.preventDefault();
    try {
      if (modeModal.editing) {
        await api.put(`/payment-modes/${modeModal.editing._id}`, {
          name: modeModal.name,
          bucket: modeModal.bucket,
          description: modeModal.description,
          status: modeModal.status,
        });
        toast.success('Payment mode updated');
      } else {
        await api.post('/payment-modes', {
          name: modeModal.name,
          bucket: modeModal.bucket,
          description: modeModal.description,
          status: modeModal.status,
        });
        toast.success('Payment mode created');
      }
      setModeModal({ open: false, editing: null, name: '', bucket: 'BANK', description: '', status: 'ACTIVE' });
      await refreshReferenceData();
      loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save payment mode'));
    }
  };

  if (loading) return <LoadingSpinner label="Loading categories & payment modes..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Categories & Payment Modes</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure Credit/Debit accounting categories and payment mode balance buckets
        </p>
      </div>

      {/* Categories */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-bold text-navy-900">Transaction Categories</h3>
          <button
            onClick={() => setCatModal({ open: true, editing: null, name: '', type: 'CREDIT', description: '', status: 'ACTIVE' })}
            className="btn-primary text-xs py-1.5"
          >
            <FiPlus className="w-4 h-4" /> Add Category
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Name</th>
                <th className="px-4 py-3 text-left">Code</th>
                <th className="px-4 py-3 text-center">Type</th>
                <th className="px-4 py-3 text-left">Description</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((c) => (
                <tr key={c._id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-navy-900">{c.name}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{c.code}</td>
                  <td className="px-4 py-2.5 text-center"><StatusBadge status={c.type} /></td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{c.description}</td>
                  <td className="px-4 py-2.5 text-center"><StatusBadge status={c.status} /></td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      onClick={() =>
                        setCatModal({
                          open: true,
                          editing: c,
                          name: c.name,
                          type: c.type,
                          description: c.description || '',
                          status: c.status,
                        })
                      }
                      className="p-1.5 rounded hover:bg-slate-100 text-slate-500"
                    >
                      <FiEdit2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Modes */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-bold text-navy-900">Payment Modes</h3>
          <button
            onClick={() => setModeModal({ open: true, editing: null, name: '', bucket: 'BANK', description: '', status: 'ACTIVE' })}
            className="btn-primary text-xs py-1.5"
          >
            <FiPlus className="w-4 h-4" /> Add Payment Mode
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Name</th>
                <th className="px-4 py-3 text-left">Code</th>
                <th className="px-4 py-3 text-center">Balance Bucket</th>
                <th className="px-4 py-3 text-left">Description</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {modes.map((m) => (
                <tr key={m._id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-navy-900">{m.name}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{m.code}</td>
                  <td className="px-4 py-2.5 text-center">
                    <span className="px-2 py-0.5 rounded bg-navy-50 text-navy-800 text-xs font-semibold">
                      {m.bucket}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{m.description}</td>
                  <td className="px-4 py-2.5 text-center"><StatusBadge status={m.status} /></td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      onClick={() =>
                        setModeModal({
                          open: true,
                          editing: m,
                          name: m.name,
                          bucket: m.bucket,
                          description: m.description || '',
                          status: m.status,
                        })
                      }
                      className="p-1.5 rounded hover:bg-slate-100 text-slate-500"
                    >
                      <FiEdit2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category Modal */}
      <Modal
        open={catModal.open}
        onClose={() => setCatModal({ ...catModal, open: false })}
        title={catModal.editing ? 'Edit Category' : 'Add Transaction Category'}
        size="sm"
      >
        <form onSubmit={saveCategory} className="space-y-4">
          <div>
            <label className="label">Name *</label>
            <input
              type="text"
              className="input-field"
              value={catModal.name}
              onChange={(e) => setCatModal({ ...catModal, name: e.target.value })}
              required
            />
          </div>
          {!catModal.editing && (
            <div>
              <label className="label">Type *</label>
              <select
                className="input-field"
                value={catModal.type}
                onChange={(e) => setCatModal({ ...catModal, type: e.target.value })}
              >
                <option value="CREDIT">CREDIT</option>
                <option value="DEBIT">DEBIT</option>
              </select>
            </div>
          )}
          <div>
            <label className="label">Description</label>
            <input
              type="text"
              className="input-field"
              value={catModal.description}
              onChange={(e) => setCatModal({ ...catModal, description: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Status</label>
            <select
              className="input-field"
              value={catModal.status}
              onChange={(e) => setCatModal({ ...catModal, status: e.target.value })}
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setCatModal({ ...catModal, open: false })}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">Save</button>
          </div>
        </form>
      </Modal>

      {/* Payment Mode Modal */}
      <Modal
        open={modeModal.open}
        onClose={() => setModeModal({ ...modeModal, open: false })}
        title={modeModal.editing ? 'Edit Payment Mode' : 'Add Payment Mode'}
        size="sm"
      >
        <form onSubmit={saveMode} className="space-y-4">
          <div>
            <label className="label">Name *</label>
            <input
              type="text"
              className="input-field"
              value={modeModal.name}
              onChange={(e) => setModeModal({ ...modeModal, name: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="label">Balance Bucket *</label>
            <select
              className="input-field"
              value={modeModal.bucket}
              onChange={(e) => setModeModal({ ...modeModal, bucket: e.target.value })}
            >
              <option value="CASH">CASH</option>
              <option value="BANK">BANK</option>
              <option value="UPI">UPI</option>
            </select>
          </div>
          <div>
            <label className="label">Description</label>
            <input
              type="text"
              className="input-field"
              value={modeModal.description}
              onChange={(e) => setModeModal({ ...modeModal, description: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Status</label>
            <select
              className="input-field"
              value={modeModal.status}
              onChange={(e) => setModeModal({ ...modeModal, status: e.target.value })}
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setModeModal({ ...modeModal, open: false })}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
