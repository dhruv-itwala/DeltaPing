import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';

const AdminAuthContext = createContext(null);

const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || '').replace(/\/+$/, '');
if (BACKEND_URL) {
  axios.defaults.baseURL = BACKEND_URL;
}

export function AdminAuthProvider({ children }) {
  const [adminUser, setAdminUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem('adminAuthToken');
    if (!token) {
      setLoading(false);
      return;
    }

    axios
      .get('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        if (res.data.user?.role === 'admin') {
          setAdminUser(res.data.user);
        } else {
          localStorage.removeItem('adminAuthToken');
          setAuthError('Access denied: Administrator privileges required.');
          setAdminUser(null);
        }
      })
      .catch(() => {
        localStorage.removeItem('adminAuthToken');
        setAdminUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const loginWithEmail = async (email, password) => {
    setAuthError(null);
    try {
      const res = await axios.post('/api/auth/admin/login', {
        email,
        password,
      });

      if (res.data.user?.role !== 'admin') {
        const msg = 'Access denied: Administrator role required.';
        setAuthError(msg);
        return { success: false, error: msg };
      }

      localStorage.setItem('adminAuthToken', res.data.token);
      setAdminUser(res.data.user);
      return { success: true };
    } catch (err) {
      const msg = err.response?.data?.message || 'Invalid administrator credentials';
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  const logout = () => {
    localStorage.removeItem('adminAuthToken');
    setAdminUser(null);
    setAuthError(null);
  };

  return (
    <AdminAuthContext.Provider
      value={{
        adminUser,
        loading,
        authError,
        backendUrl: BACKEND_URL,
        loginWithEmail,
        logout,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return context;
}
