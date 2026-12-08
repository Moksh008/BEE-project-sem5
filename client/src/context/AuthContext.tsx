import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiUrl } from '../lib/api';

export type UserRole = 'student' | 'admin';

export interface User {
  id?: string;
  username: string;
  email?: string;
  uid?: string;
  idToken?: string;
  role?: UserRole;
  /** Which sign-in method created this session: 'local' | 'otp' */
  provider?: string;
  isEmailVerified?: boolean;
  hasPassword?: boolean;
}

export interface RegisterResult {
  emailSent: boolean;
  emailNotice?: string;
}

export interface AuthContextType {
  user: User | null;
  requestRegistrationOtp: (name: string, email: string, password: string) => Promise<string>;
  verifyRegistrationOtp: (email: string, otp: string) => Promise<RegisterResult>;
  loginWithPassword: (email: string, password: string) => Promise<void>;
  requestLoginOtp: (email: string) => Promise<string>;
  verifyLoginOtp: (email: string, otp: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<string>;
  confirmPasswordReset: (email: string, otp: string, newPassword: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<string>;
  getAuthHeaders: () => Promise<Record<string, string>>;
  logout: () => void;
}

const authStorageKey = 'quiz-master-auth';
const leaderboardStorageKey = 'quiz-master-leaderboard';
const AuthContext = createContext<AuthContextType | null>(null);

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(authStorageKey);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [user, setUser] = useState<User | null>(readStoredUser);

  const saveLocalSession = useCallback((nextUser: User) => {
    localStorage.setItem(authStorageKey, JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(authStorageKey);
    localStorage.removeItem(leaderboardStorageKey);
    setUser(null);
  }, []);

  // Sync latest role and profile fields from backend /api/auth/me on mount; clear expired/invalid sessions
  useEffect(() => {
    if (!user?.idToken) return;
    let active = true;

    fetch(apiUrl('/api/auth/me'), {
      headers: { Authorization: `Bearer ${user.idToken}` },
    })
      .then(async (res) => {
        if (res.status === 401) {
          if (active) logout();
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data) => {
        if (!active || !data) return;
        setUser((prev) => {
          if (!prev) return prev;
          const nextRole: UserRole = data.role === 'admin' ? 'admin' : 'student';
          const nextName = data.displayName || prev.username;
          const nextVerified = Boolean(data.isEmailVerified);
          const nextHasPassword =
            data.hasPassword !== undefined ? Boolean(data.hasPassword) : prev.hasPassword;
          const nextUid = data.firebaseUid || prev.uid;

          if (
            nextRole === prev.role &&
            nextName === prev.username &&
            nextVerified === prev.isEmailVerified &&
            nextHasPassword === prev.hasPassword &&
            nextUid === prev.uid
          ) {
            return prev;
          }

          const updated: User = {
            ...prev,
            uid: nextUid,
            role: nextRole,
            username: nextName,
            isEmailVerified: nextVerified,
            hasPassword: nextHasPassword,
          };
          localStorage.setItem(authStorageKey, JSON.stringify(updated));
          return updated;
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [user?.idToken, logout]);

  const requestRegistrationOtp = useCallback(
    async (name: string, email: string, password: string): Promise<string> => {
      const res = await fetch(apiUrl('/api/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not send registration verification OTP.');
      }
      return data.message || 'Verification OTP sent to your email.';
    },
    []
  );

  const verifyRegistrationOtp = useCallback(
    async (email: string, otp: string): Promise<RegisterResult> => {
      const res = await fetch(apiUrl('/api/auth/register/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Registration verification failed.');
      }

      const nextUser: User = {
        id: data.user?.id,
        username: data.user?.displayName || email.split('@')[0],
        email: data.user?.email || email,
        uid: data.user?.firebaseUid,
        idToken: data.token,
        role: data.user?.role === 'admin' ? 'admin' : 'student',
        provider: 'local',
        isEmailVerified: Boolean(data.user?.isEmailVerified),
        hasPassword: data.user?.hasPassword !== undefined ? Boolean(data.user.hasPassword) : true,
      };
      saveLocalSession(nextUser);
      return {
        emailSent: Boolean(data.emailSent),
        emailNotice: data.emailNotice,
      };
    },
    [saveLocalSession]
  );

  const loginWithPassword = useCallback(
    async (email: string, password: string): Promise<void> => {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Sign-in failed.');
      }

      const nextUser: User = {
        id: data.user?.id,
        username: data.user?.displayName || email.split('@')[0],
        email: data.user?.email || email,
        uid: data.user?.firebaseUid,
        idToken: data.token,
        role: data.user?.role === 'admin' ? 'admin' : 'student',
        provider: 'local',
        isEmailVerified: Boolean(data.user?.isEmailVerified),
        hasPassword: data.user?.hasPassword !== undefined ? Boolean(data.user.hasPassword) : true,
      };
      saveLocalSession(nextUser);
    },
    [saveLocalSession]
  );

  const requestLoginOtp = useCallback(async (email: string): Promise<string> => {
    const res = await fetch(apiUrl('/api/auth/login-otp/request'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not send OTP.');
    }
    return data.message || 'OTP sent to your email.';
  }, []);

  const verifyLoginOtp = useCallback(
    async (email: string, otp: string): Promise<void> => {
      const res = await fetch(apiUrl('/api/auth/login-otp/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'OTP verification failed.');
      }

      const nextUser: User = {
        id: data.user?.id,
        username: data.user?.displayName || email.split('@')[0],
        email: data.user?.email || email,
        uid: data.user?.firebaseUid,
        idToken: data.token,
        role: data.user?.role === 'admin' ? 'admin' : 'student',
        provider: 'otp',
        isEmailVerified: Boolean(data.user?.isEmailVerified),
        hasPassword: Boolean(data.user?.hasPassword),
      };
      saveLocalSession(nextUser);
    },
    [saveLocalSession]
  );

  const requestPasswordReset = useCallback(async (email: string): Promise<string> => {
    const res = await fetch(apiUrl('/api/auth/password-reset/request'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not send password reset OTP.');
    }
    return data.message || 'Password reset OTP sent to your email.';
  }, []);

  const confirmPasswordReset = useCallback(
    async (email: string, otp: string, newPassword: string): Promise<void> => {
      const res = await fetch(apiUrl('/api/auth/password-reset/confirm'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not reset password.');
      }

      const nextUser: User = {
        id: data.user?.id,
        username: data.user?.displayName || email.split('@')[0],
        email: data.user?.email || email,
        uid: data.user?.firebaseUid,
        idToken: data.token,
        role: data.user?.role === 'admin' ? 'admin' : 'student',
        provider: 'local',
        isEmailVerified: Boolean(data.user?.isEmailVerified),
        hasPassword: true,
      };
      saveLocalSession(nextUser);
    },
    [saveLocalSession]
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<string> => {
      if (!user?.idToken) {
        throw new Error('You must be signed in to change your password.');
      }
      const res = await fetch(apiUrl('/api/auth/change-password'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.idToken}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401 && !/current password/i.test(data.error || '')) {
          logout();
        }
        throw new Error(data.error || 'Failed to update password.');
      }
      setUser((prev) => {
        if (!prev) return prev;
        const updated: User = {
          ...prev,
          hasPassword: true,
          ...(typeof data.token === 'string' && data.token ? { idToken: data.token } : {}),
        };
        localStorage.setItem(authStorageKey, JSON.stringify(updated));
        return updated;
      });
      return data.message || 'Password updated successfully.';
    },
    [user?.idToken, logout]
  );

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (user?.idToken) {
      return { Authorization: `Bearer ${user.idToken}` };
    }
    if (user?.username) {
      return { 'x-user-name': user.username };
    }
    return {};
  }, [user]);

  const value = useMemo(
    () => ({
      user,
      requestRegistrationOtp,
      verifyRegistrationOtp,
      loginWithPassword,
      requestLoginOtp,
      verifyLoginOtp,
      requestPasswordReset,
      confirmPasswordReset,
      changePassword,
      getAuthHeaders,
      logout,
    }),
    [
      user,
      requestRegistrationOtp,
      verifyRegistrationOtp,
      loginWithPassword,
      requestLoginOtp,
      verifyLoginOtp,
      requestPasswordReset,
      confirmPasswordReset,
      changePassword,
      getAuthHeaders,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
