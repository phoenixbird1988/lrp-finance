import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { FiLock, FiMail, FiShield, FiArrowRight } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../services/api';

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data) => {
    setSubmitting(true);
    try {
      await login(data.email, data.password);
      toast.success('Welcome back! Signed in successfully.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Invalid email or password'));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (email, password) => {
    setValue('email', email);
    setValue('password', password);
  };

  return (
    <div className="min-h-screen flex bg-slate-100">
      {/* Left branding panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-navy-900 text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-navy-700/40" />
        <div className="absolute -bottom-32 -left-24 w-96 h-96 rounded-full bg-emerald-600/20" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500 flex items-center justify-center font-extrabold text-navy-950">
            BA
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">BranchAccounts</h1>
            <p className="text-xs text-navy-300 uppercase tracking-wider">Enterprise Finance Suite</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <h2 className="text-4xl font-bold leading-tight">
            Multi-Branch Financial Control & Real-Time Reconciliation
          </h2>
          <p className="text-navy-200 text-sm leading-relaxed">
            Manage daily branch credits and debits, Cash / Bank / UPI ledger balances, Indian Financial
            Year reporting (April–March), day-end cash closing, and auditable reversal workflows.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-4">
            <div className="bg-navy-800/80 border border-navy-700 rounded-xl p-3.5">
              <p className="text-emerald-400 font-bold text-sm">Paise-Accurate Ledger</p>
              <p className="text-navy-300 text-xs mt-1">Zero floating-point rounding drift.</p>
            </div>
            <div className="bg-navy-800/80 border border-navy-700 rounded-xl p-3.5">
              <p className="text-emerald-400 font-bold text-sm">Role & Branch RBAC</p>
              <p className="text-navy-300 text-xs mt-1">Admin, Manager & Staff access control.</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-navy-300">
          <FiShield className="w-4 h-4 text-emerald-400" />
          <span>Secured with JWT Rotation, CSRF Protection, Audit Trails & Asia/Kolkata IST</span>
        </div>
      </div>

      {/* Right login form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="card p-8 shadow-lg">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-navy-900">Sign In</h2>
              <p className="text-sm text-slate-500 mt-1">Access your branch accounting workspace</p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="label" htmlFor="email">Email Address</label>
                <div className="relative">
                  <FiMail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    id="email"
                    type="email"
                    placeholder="admin@apexbranches.in"
                    className="input-field pl-9"
                    {...register('email', { required: 'Email is required' })}
                  />
                </div>
                {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <label className="label" htmlFor="password">Password</label>
                <div className="relative">
                  <FiLock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    id="password"
                    type="password"
                    placeholder="Enter your password"
                    className="input-field pl-9"
                    {...register('password', { required: 'Password is required' })}
                  />
                </div>
                {errors.password && <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>}
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5 mt-2">
                {submitting ? 'Signing in...' : 'Sign In to Dashboard'}
                {!submitting && <FiArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-200">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                Quick Demo Accounts (Seeded)
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo('admin@apexbranches.in', 'Admin@123')}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-navy-50 hover:border-navy-300 text-xs font-semibold text-navy-800 transition-colors"
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('manager.chn@apexbranches.in', 'Manager@123')}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-navy-50 hover:border-navy-300 text-xs font-semibold text-navy-800 transition-colors"
                >
                  Manager
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('staff.chn@apexbranches.in', 'Staff@123')}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-navy-50 hover:border-navy-300 text-xs font-semibold text-navy-800 transition-colors"
                >
                  Staff
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
