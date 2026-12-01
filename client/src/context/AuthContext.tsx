import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  loginWithGooglePopup,
  loginWithEmailAndPassword,
  getFreshIdToken,
  logoutFirebase,
  subscribeIdTokenChanges,
} from '../lib/firebase';
import { apiUrl } from '../lib/api';

export type UserRole = 'student' | 'admin';

export interface User {
  id?: string;
  username: string;
  email?: string;
  uid?: string;
  idToken?: string;
  role?: UserRole;
  /** Which sign-in method created this session: 'local' | 'otp' | 'google' | 'email' */
  provider?: string;
}

export interface RegisterResult {
  emailSent: boolean;
  emailNotice?: string;
}

export interface AuthContextType {
  user: User | null;
  registerUser: (name: string, email: string, password: string) => Promise<RegisterResult>;
  loginWithPassword: (email: string, password: string) => Promise<void>;
  requestLoginOtp: (email: string) => Promise<string>;
  verifyLoginOtp: (email: string, otp: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  getAuthHeaders: () => Promise<Record<string, string>>;
  logout: () => void;
}

const authStorageKey = 'quiz-master-auth';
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

  // Keep Firebase ID tokens fresh when signed in via Firebase OAuth
  useEffect(() => {
    return subscribeIdTokenChanges(async (firebaseUser) => {
      if (!firebaseUser) return;
      try {
        const freshToken = await firebaseUser.getIdToken();
        setUser((prev) => {
          if (!prev || prev.uid !== firebaseUser.uid) return prev;
          if (prev.provider !== 'google' && prev.provider !== 'email') return prev;
          if (prev.idToken === freshToken) return prev;
          const updated = { ...prev, idToken: freshToken };
          localStorage.setItem(authStorageKey, JSON.stringify(updated));
          return updated;
        });
      } catch {
        // Ignore refresh failures when offline
      }
    });
  }, []);

  // Sync latest role and profile fields from backend /api/auth/me on mount
  useEffect(() => {
    if (!user?.idToken) return;
    let active = true;
    fetch(apiUrl('/api/auth/me'), {
      headers: { Authorization: `Bearer ${user.idToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const nextRole: UserRole = data.role === 'admin' ? 'admin' : 'student';
        const nextName = data.displayName || user.username;
        if (nextRole !== user.role || nextName !== user.username) {
          const updated: User = { ...user, role: nextRole, username: nextName };
          localStorage.setItem(authStorageKey, JSON.stringify(updated));
          setUser(updated);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [user?.idToken]);

  const saveLocalSession = useCallback((nextUser: User) => {
    localStorage.setItem(authStorageKey, JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const registerUser = useCallback(
    async (name: string, email: string, password: string): Promise<RegisterResult> => {
      const res = await fetch(apiUrl('/api/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Registration failed.');
      }

      const nextUser: User = {
        id: data.user?.id,
        username: data.user?.displayName || name,
        email: data.user?.email || email,
        uid: data.user?.firebaseUid,
        idToken: data.token,
        role: data.user?.role === 'admin' ? 'admin' : 'student',
        provider: 'local',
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
      };
      saveLocalSession(nextUser);
    },
    [saveLocalSession]
  );

  async function persistFirebaseSession(nextUser: User) {
    saveLocalSession(nextUser);

    try {
      const syncRes = await fetch(apiUrl('/api/auth/sync'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(nextUser.idToken ? { Authorization: `Bearer ${nextUser.idToken}` } : {}),
        },
        body: JSON.stringify({
          displayName: nextUser.username,
        }),
      });
      if (syncRes.ok) {
        const syncData = await syncRes.json().catch(() => null);
        if (syncData?.user?.role) {
          saveLocalSession({
            ...nextUser,
            id: syncData.user.id,
            role: syncData.user.role === 'admin' ? 'admin' : 'student',
          });
        }
      }
    } catch (err) {
      console.warn('Backend sync failed during login:', err);
    }
  }

  const loginWithGoogle = useCallback(async () => {
    const result = await loginWithGooglePopup();
    const firebaseUser = result.user;
    const idToken = await firebaseUser.getIdToken();

    const nextUser: User = {
      username: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Scholar',
      email: firebaseUser.email || undefined,
      uid: firebaseUser.uid,
      idToken,
      role: 'student',
      provider: 'google',
    };

    await persistFirebaseSession(nextUser);
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    const credential = await loginWithEmailAndPassword(email, password);
    const firebaseUser = credential.user;
    const idToken = await firebaseUser.getIdToken();

    const nextUser: User = {
      username: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Scholar',
      email: firebaseUser.email || email,
      uid: firebaseUser.uid,
      idToken,
      role: 'student',
      provider: 'email',
    };

    await persistFirebaseSession(nextUser);
  }, []);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (user?.provider === 'google' || user?.provider === 'email') {
      const freshToken = await getFreshIdToken();
      if (freshToken) {
        return { Authorization: `Bearer ${freshToken}` };
      }
    }
    if (user?.idToken) {
      return { Authorization: `Bearer ${user.idToken}` };
    }
    if (user?.username) {
      return { 'x-user-name': user.username };
    }
    return {};
  }, [user]);

  const logout = useCallback(() => {
    localStorage.removeItem(authStorageKey);
    setUser(null);
    void logoutFirebase();
  }, []);

  const value = useMemo(
    () => ({
      user,
      registerUser,
      loginWithPassword,
      requestLoginOtp,
      verifyLoginOtp,
      loginWithGoogle,
      loginWithEmail,
      getAuthHeaders,
      logout,
    }),
    [
      user,
      registerUser,
      loginWithPassword,
      requestLoginOtp,
      verifyLoginOtp,
      loginWithGoogle,
      loginWithEmail,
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
