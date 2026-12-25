import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('bams_user');
      return saved ? JSON.parse(saved) : null;
    } catch (_e) {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);
  const [branches, setBranches] = useState([]);
  const [categories, setCategories] = useState([]);
  const [paymentModes, setPaymentModes] = useState([]);
  const [selectedBranchId, setSelectedBranchId] = useState('ALL');

  const loadReferenceData = useCallback(async () => {
    try {
      const [brRes, catRes, modeRes] = await Promise.all([
        api.get('/branches'),
        api.get('/categories'),
        api.get('/payment-modes'),
      ]);
      const brList = brRes.data.data || [];
      setBranches(brList);
      setCategories(catRes.data.data || []);
      setPaymentModes(modeRes.data.data || []);
      setSelectedBranchId((prev) => {
        if (prev === 'ALL') {
          return brList.length === 1 ? brList[0]._id : 'ALL';
        }
        return brList.some((b) => b._id === prev) ? prev : brList.length === 1 ? brList[0]._id : 'ALL';
      });
    } catch (_err) {
      // ignore if unauthenticated
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem('bams_access_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      const currentUser = res.data.data.user;
      setUser(currentUser);
      localStorage.setItem('bams_user', JSON.stringify(currentUser));
      await loadReferenceData();
    } catch (_err) {
      localStorage.removeItem('bams_access_token');
      localStorage.removeItem('bams_refresh_token');
      localStorage.removeItem('bams_user');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [loadReferenceData]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { accessToken, refreshToken, csrfToken, user: loggedUser } = res.data.data;
    localStorage.setItem('bams_access_token', accessToken);
    localStorage.setItem('bams_refresh_token', refreshToken);
    if (csrfToken) localStorage.setItem('bams_csrf_token', csrfToken);
    localStorage.setItem('bams_user', JSON.stringify(loggedUser));
    setUser(loggedUser);
    await loadReferenceData();
    return loggedUser;
  };

  const logout = async () => {
    try {
      const refreshToken = localStorage.getItem('bams_refresh_token');
      await api.post('/auth/logout', refreshToken ? { refreshToken } : {});
    } catch (_e) {
      // proceed with client logout
    }
    localStorage.removeItem('bams_access_token');
    localStorage.removeItem('bams_refresh_token');
    localStorage.removeItem('bams_csrf_token');
    localStorage.removeItem('bams_user');
    setUser(null);
    setBranches([]);
    setCategories([]);
    setPaymentModes([]);
  };

  const hasPermission = (key) => {
    if (!user) return false;
    if (user.role === 'ADMIN') return true;
    return Boolean(user.permissions && user.permissions[key]);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        branches,
        categories,
        paymentModes,
        selectedBranchId,
        setSelectedBranchId,
        login,
        logout,
        hasPermission,
        refreshReferenceData: loadReferenceData,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
