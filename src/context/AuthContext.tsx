import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, setInMemoryAccessToken } from '../services/api.ts';
import { AuthUser, UserRole } from '../types/index.ts';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    adminPasscode?: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const restored = await authApi.refresh();
        if (mounted && restored) {
          setInMemoryAccessToken(restored.accessToken);
          setUser(restored.user);
        }
      } catch {
        // Not signed in yet
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login({ email, password });
    setInMemoryAccessToken(res.accessToken);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      role: UserRole;
      adminPasscode?: string;
    }) => {
      const res = await authApi.register(payload);
      setInMemoryAccessToken(res.accessToken);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session state even if network fails
    }
    setInMemoryAccessToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

export function getDashboardPathForRole(role: UserRole): string {
  switch (role) {
    case 'organiser':
      return '/dashboard/organiser';
    case 'scorer':
      return '/dashboard/scorer';
    case 'admin':
      return '/dashboard/admin';
    default:
      return '/dashboard/viewer';
  }
}
