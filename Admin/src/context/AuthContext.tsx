import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import axios from "axios";
import * as SecureStore from "expo-secure-store";
import api, { clearToken, saveToken } from "../services/api";

export type UserRole = "customer" | "provider" | "admin";
export type AppUser = { id: string; name: string; email: string; phone: string; role: UserRole };
type AuthContextValue = {
  user: AppUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function isAdminUser(value: unknown): value is AppUser {
  if (!value || typeof value !== "object") return false;
  const user = value as Record<string, unknown>;
  return user.role === "admin"
    && typeof user.id === "string"
    && typeof user.name === "string"
    && typeof user.email === "string"
    && typeof user.phone === "string";
}

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const response = await api.get("/auth/me");
    if (!isAdminUser(response.data.user)) {
      await clearToken();
      setUser(null);
      throw new Error("This app is only for administrator accounts.");
    }
    setUser(response.data.user);
  }, []);

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const token = await SecureStore.getItemAsync("kaamzo_token");
        if (token) {
          const response = await api.get("/auth/me");
          if (active && isAdminUser(response.data.user)) setUser(response.data.user);
          else if (active) await clearToken();
        }
      } catch (error) {
        if (axios.isAxiosError(error) && [401, 403].includes(error.response?.status || 0)) {
          await clearToken();
        } else {
          console.error("Could not restore the admin session", error);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void restore();
    return () => { active = false; };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const response = await api.post("/auth/admin/login", { email, password });
    if (!isAdminUser(response.data.user)) {
      await clearToken();
      throw new Error("This app is only for administrator accounts.");
    }
    await saveToken(response.data.token as string);
    setUser(response.data.user);
  }, []);

  const signOut = useCallback(async () => {
    await clearToken();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, signIn, signOut, refreshUser }), [user, loading, signIn, signOut, refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
