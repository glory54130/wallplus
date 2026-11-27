"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { getFirebaseAuth, isFirebaseConfigured } from "./firebase";
import { ADMIN_EMAIL } from "@/types/wallplus";
import { generateId } from "./utils";

export interface WallplusUser {
  uid: string;
  displayName: string;
  email: string | null;
  isInstructor: boolean;
  isAnonymous: boolean;
}

interface AuthContextValue {
  user: WallplusUser | null;
  loading: boolean;
  isDemoMode: boolean;
  authError: string | null;
  signInAsInstructor: () => Promise<boolean>;
  joinAsStudent: (nickname: string) => Promise<WallplusUser>;
  switchDemoRole: (role: "instructor" | "student", nickname?: string) => void;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const NICKNAME_STORAGE_KEY = "wallplus_student_nickname";
const DEMO_USER_STORAGE_KEY = "wallplus_demo_user";

function mapFirebaseUser(fbUser: User, storedNickname: string): WallplusUser {
  const email = fbUser.email || null;
  const isInstructor = Boolean(
    email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase() && fbUser.emailVerified
  );
  return {
    uid: fbUser.uid,
    displayName: isInstructor
      ? fbUser.displayName || "講師"
      : storedNickname || fbUser.displayName || "課堂學員",
    email,
    isInstructor,
    isAnonymous: fbUser.isAnonymous,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Security guardrail: NEVER allow Demo Mode bypass in production builds.
  const isDemoMode =
    process.env.NODE_ENV !== "production" && !isFirebaseConfigured();
  const [user, setUser] = useState<WallplusUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (isDemoMode) {
      try {
        const raw = localStorage.getItem(DEMO_USER_STORAGE_KEY);
        if (raw) {
          setUser(JSON.parse(raw) as WallplusUser);
        }
      } catch {
        // ignore storage parse error
      }
      setLoading(false);
      return;
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      setLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        const nick = localStorage.getItem(NICKNAME_STORAGE_KEY) || "";
        setUser(mapFirebaseUser(fbUser, nick));
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsub();
  }, [isDemoMode]);

  const signInAsInstructor = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    if (isDemoMode) {
      const demoInstructor: WallplusUser = {
        uid: "demo_instructor",
        displayName: "示範講師",
        email: ADMIN_EMAIL,
        isInstructor: true,
        isAnonymous: false,
      };
      localStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(demoInstructor));
      setUser(demoInstructor);
      return true;
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthError("系統尚未完成 Firebase 連線設定，無法登入管理後台。");
      return false;
    }

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const result = await signInWithPopup(auth, provider);
      const email = result.user.email || "";
      if (email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
        await signOut(auth);
        setAuthError("此帳號無講師後台管理權限，請改用授權的講師 Google 帳號登入。");
        return false;
      }
      setUser(mapFirebaseUser(result.user, ""));
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Google 登入失敗，請稍後再試。";
      setAuthError(msg);
      return false;
    }
  }, [isDemoMode]);

  const joinAsStudent = useCallback(
    async (nickname: string): Promise<WallplusUser> => {
      setAuthError(null);
      const cleanName = nickname.trim() || "匿名學員";
      localStorage.setItem(NICKNAME_STORAGE_KEY, cleanName);

      if (isDemoMode) {
        const existingUid =
          user && !user.isInstructor ? user.uid : generateId("student");
        const demoStudent: WallplusUser = {
          uid: existingUid,
          displayName: cleanName,
          email: null,
          isInstructor: false,
          isAnonymous: true,
        };
        localStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(demoStudent));
        setUser(demoStudent);
        return demoStudent;
      }

      const auth = getFirebaseAuth();
      if (!auth) {
        throw new Error("Firebase 尚未初始化");
      }

      if (auth.currentUser) {
        const updated = mapFirebaseUser(auth.currentUser, cleanName);
        setUser(updated);
        return updated;
      }

      const cred = await signInAnonymously(auth);
      const mapped = mapFirebaseUser(cred.user, cleanName);
      setUser(mapped);
      return mapped;
    },
    [isDemoMode, user]
  );

  const switchDemoRole = useCallback(
    (role: "instructor" | "student", nickname?: string) => {
      if (!isDemoMode) return;
      if (role === "instructor") {
        const demoInstructor: WallplusUser = {
          uid: "demo_instructor",
          displayName: "示範講師",
          email: ADMIN_EMAIL,
          isInstructor: true,
          isAnonymous: false,
        };
        localStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(demoInstructor));
        setUser(demoInstructor);
      } else {
        const nick =
          nickname?.trim() ||
          localStorage.getItem(NICKNAME_STORAGE_KEY) ||
          "學員小明";
        localStorage.setItem(NICKNAME_STORAGE_KEY, nick);
        const demoStudent: WallplusUser = {
          uid: "demo_student_preview",
          displayName: nick,
          email: null,
          isInstructor: false,
          isAnonymous: true,
        };
        localStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(demoStudent));
        setUser(demoStudent);
      }
    },
    [isDemoMode]
  );

  const logout = useCallback(async () => {
    setAuthError(null);
    if (isDemoMode) {
      localStorage.removeItem(DEMO_USER_STORAGE_KEY);
      setUser(null);
      return;
    }
    const auth = getFirebaseAuth();
    if (auth) {
      await signOut(auth);
    }
    setUser(null);
  }, [isDemoMode]);

  const clearError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoMode,
        authError,
        signInAsInstructor,
        joinAsStudent,
        switchDemoRole,
        logout,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
