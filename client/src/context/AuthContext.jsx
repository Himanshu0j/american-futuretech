import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../lib/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('aft_admin_token') || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const activeToken = token;

    const fetchUser = async (attempt = 0) => {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await api.get('/auth/me', {
          headers: { Authorization: `Bearer ${activeToken}` },
        });
        if (cancelled) return;
        if (res.data.success) {
          setUser(res.data.user);
        } else {
          logout();
        }
      } catch (err) {
        if (cancelled) return;

        // A newer login may have replaced this token while the request was in
        // flight. A stale 401 belongs to the old session, never the new one.
        const currentToken = localStorage.getItem('aft_admin_token') || localStorage.getItem('token');
        if (currentToken && currentToken !== activeToken) return;

        const status = err.response?.status;
        if (status === 401 || status === 403) {
          // The server explicitly rejected this token: the session really is over.
          console.error('Session verification failed:', err);
          logout();
        } else if (attempt === 0) {
          // Network drop or 5xx must not sign a student out mid-login. Retry once.
          await new Promise((resolve) => setTimeout(resolve, 800));
          if (!cancelled) return fetchUser(1);
        } else {
          console.error('Session verification failed:', err);
        }
      }
      if (!cancelled) setLoading(false);
    };

    fetchUser();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const login = async (emailOrToken, passwordOrUser) => {
    if (typeof passwordOrUser === 'object' || (typeof emailOrToken === 'string' && emailOrToken.startsWith('ey'))) {
      const tokenVal = emailOrToken;
      const userVal = passwordOrUser;
      localStorage.setItem('aft_admin_token', tokenVal);
      localStorage.setItem('token', tokenVal);
      setToken(tokenVal);
      setUser(userVal);
      return { success: true, token: tokenVal, user: userVal };
    }
    const res = await api.post('/auth/login', { email: emailOrToken, password: passwordOrUser });
    if (res.data.success) {
      localStorage.setItem('aft_admin_token', res.data.token);
      localStorage.setItem('token', res.data.token);
      setToken(res.data.token);
      setUser(res.data.user);
      return res.data;
    }
    throw new Error(res.data.message || 'Login failed');
  };

  const logout = () => {
    // Tell the API before dropping the token: the student access log needs a
    // real "kab logout kiya" timestamp, not a session that stays open forever.
    const currentToken = localStorage.getItem('aft_admin_token') || localStorage.getItem('token');
    if (currentToken) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentToken}` },
        keepalive: true,
      }).catch(() => {});
    }
    localStorage.removeItem('aft_admin_token');
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user,
        loading,
        login,
        logout,
        isSuperAdmin: user?.role === 'SuperAdmin' || user?.role === 'SUPERADMIN',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
