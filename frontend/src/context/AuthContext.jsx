import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import { useGoogleAuth } from 'delta-react-google-authentication';

const AuthContext = createContext(null);

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

export function AuthProvider({ children }) {
  const { user: googleUser, loading: googleLoading, logout: googleLogout } = useGoogleAuth(BACKEND_URL);

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (googleUser) {
      setUser(googleUser);
      setLoading(false);
    } else if (!googleLoading) {
      const token = localStorage.getItem('authToken');
      if (token) {
        axios
          .get(`${BACKEND_URL}/api/auth/me`, {
            headers: { Authorization: `Bearer ${token}` },
          })
          .then((res) => {
            setUser(res.data.user);
          })
          .catch(() => {
            localStorage.removeItem('authToken');
            setUser(null);
          })
          .finally(() => setLoading(false));
      } else {
        setUser(null);
        setLoading(false);
      }
    }
  }, [googleUser, googleLoading]);

  const logout = () => {
    googleLogout();
    localStorage.removeItem('authToken');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading: loading || googleLoading,
        backendUrl: BACKEND_URL,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
