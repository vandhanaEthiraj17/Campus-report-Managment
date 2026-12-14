import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api, { setApiAuthToken, getApiAuthToken } from '../services/api';
import type { IUser, UserRole } from '../types/index';

interface AuthContextType {
  user: IUser | null;
  token: string | null;
  isLoading: boolean;
  login: (identifier: string, password: string, role?: UserRole) => Promise<void>;
  requestOtp: (data: {
    identifier: string;
    mobile: string;
    role: UserRole;
    channel?: 'sms' | 'whatsapp';
  }) => Promise<{
    success: boolean;
    message: string;
    channel: string;
    cooldownSeconds: number;
    expiresInSeconds: number;
    maskedPhone: string;
    devOtp?: string;
    whatsappUrl?: string;
    smsUrl?: string;
  }>;
  verifyOtp: (data: {
    identifier: string;
    mobile: string;
    code: string;
  }) => Promise<{ success: boolean; message: string }>;
  verifyIdentity: (data: {
    identifier: string;
    dob?: string;
    mobile?: string;
    role: UserRole;
  }) => Promise<{ success: boolean; message: string; name: string; department: string; identifier: string; role: string; phone?: string }>;
  register: (data: {
    name?: string;
    mobile: string;
    email?: string;
    password: string;
    confirmPassword?: string;
    role?: UserRole;
    identifier?: string;
    dob?: string;
    otp?: string;
    channel?: 'sms' | 'whatsapp';
  }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => getApiAuthToken());
  const [user, setUser] = useState<IUser | null>(() => {
    try {
      const saved = localStorage.getItem('smart_campus_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const logout = useCallback(() => {
    setApiAuthToken(null);
    try {
      localStorage.removeItem('smart_campus_token');
      localStorage.removeItem('smart_campus_user');
    } catch {
      // ignore
    }
    setToken(null);
    setUser(null);
  }, []);

  // Listen for centralized 401 unauthorized notifications
  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener('smartcampus:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('smartcampus:unauthorized', handleUnauthorized);
    };
  }, [logout]);

  // Synchronize initial session and validate with /auth/me
  useEffect(() => {
    const currentToken = getApiAuthToken();
    if (currentToken) {
      setApiAuthToken(currentToken);
    }

    const fetchUser = async () => {
      if (!currentToken) {
        setIsLoading(false);
        return;
      }
      try {
        const res = await api.get('/auth/me');
        if (res.data?.user) {
          setUser(res.data.user);
          try {
            localStorage.setItem('smart_campus_user', JSON.stringify(res.data.user));
          } catch {}
        }
      } catch (err: any) {
        console.error('Failed to validate user session with backend', err);
        // Only invalidate if the server explicitly confirmed token invalidity (401 / 403)
        if (err.response?.status === 401 || err.response?.status === 403) {
          logout();
        }
      } finally {
        setIsLoading(false);
      }
    };
    fetchUser();
  }, [token, logout]);

  const login = async (identifier: string, password: string, role?: UserRole) => {
    const res = await api.post('/auth/login', { identifier, password, role });
    const { token: authToken, user: userData } = res.data;

    setApiAuthToken(authToken);
    try {
      localStorage.setItem('smart_campus_token', authToken);
      localStorage.setItem('smart_campus_user', JSON.stringify(userData));
    } catch (err) {
      console.warn('Failed to store session in localStorage', err);
    }

    setToken(authToken);
    setUser(userData);
  };

  const verifyIdentity = async (data: {
    identifier: string;
    dob?: string;
    mobile?: string;
    role: UserRole;
  }) => {
    const res = await api.post('/auth/verify-identity', data);
    return res.data;
  };

  const requestOtp = async (data: {
    identifier: string;
    mobile: string;
    role: UserRole;
    channel?: 'sms' | 'whatsapp';
  }) => {
    const res = await api.post('/auth/request-otp', data);
    return res.data;
  };

  const verifyOtp = async (data: {
    identifier: string;
    mobile: string;
    code: string;
  }) => {
    const res = await api.post('/auth/verify-otp', data);
    return res.data;
  };

  const register = async (data: {
    name?: string;
    mobile: string;
    email?: string;
    password: string;
    confirmPassword?: string;
    role?: UserRole;
    identifier?: string;
    dob?: string;
    otp?: string;
    channel?: 'sms' | 'whatsapp';
  }) => {
    const res = await api.post('/auth/register', data);
    const { token: authToken, user: userData } = res.data;

    setApiAuthToken(authToken);
    try {
      localStorage.setItem('smart_campus_token', authToken);
      localStorage.setItem('smart_campus_user', JSON.stringify(userData));
    } catch (err) {
      console.warn('Failed to store session in localStorage', err);
    }

    setToken(authToken);
    setUser(userData);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        requestOtp,
        verifyOtp,
        verifyIdentity,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
