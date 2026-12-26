import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../services/api';
import { AllergenKey, CityName, DietaryPreference, PreferredLanguage, UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  googleConfig: { googleEnabled: boolean; googleClientId: string | null };
  login: (email: string, password: string, rememberMe: boolean) => Promise<string>;
  signup: (payload: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
    acceptedTerms: boolean;
  }) => Promise<string>;
  googleSignIn: (idToken: string) => Promise<string>;
  logout: () => Promise<void>;
  updateProfile: (payload: {
    fullName?: string;
    city?: CityName;
    deliveryAddress?: string;
    dietaryPreference?: DietaryPreference;
    allergens?: AllergenKey[];
    defaultBudget?: number;
    preferredLanguage?: PreferredLanguage;
  }) => Promise<UserProfile>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [googleConfig, setGoogleConfig] = useState<{ googleEnabled: boolean; googleClientId: string | null }>({
    googleEnabled: false,
    googleClientId: null,
  });

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiRequest<{ user: UserProfile }>('/api/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
      setAuthToken(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const cfg = await apiRequest<{ googleEnabled: boolean; googleClientId: string | null }>('/api/auth/config');
        if (active) setGoogleConfig(cfg);
      } catch {
        // Keep defaults
      }
      try {
        const me = await apiRequest<{ user: UserProfile }>('/api/auth/me');
        if (active) setUser(me.user);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string, rememberMe: boolean) => {
    const res = await apiRequest<{ token: string; user: UserProfile; message: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, rememberMe }),
    });
    setAuthToken(res.token);
    setUser(res.user);
    return res.message;
  }, []);

  const signup = useCallback(async (payload: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
    acceptedTerms: boolean;
  }) => {
    const res = await apiRequest<{ token: string; user: UserProfile; message: string }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    setUser(res.user);
    return res.message;
  }, []);

  const googleSignIn = useCallback(async (idToken: string) => {
    const res = await apiRequest<{ token: string; user: UserProfile; message: string }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    setAuthToken(res.token);
    setUser(res.user);
    return res.message;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    setAuthToken(null);
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (payload: {
    fullName?: string;
    city?: CityName;
    deliveryAddress?: string;
    dietaryPreference?: DietaryPreference;
    allergens?: AllergenKey[];
    defaultBudget?: number;
    preferredLanguage?: PreferredLanguage;
  }) => {
    const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    setUser(res.user);
    return res.user;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        googleConfig,
        login,
        signup,
        googleSignIn,
        logout,
        updateProfile,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
