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
  signUp: (values: Record<string, unknown>) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const response = await api.get("/auth/me");
    setUser(response.data.user as AppUser);
  }, []);

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const token = await SecureStore.getItemAsync("kaamzo_token");
        if (token) {
          const response = await api.get("/auth/me");
          if (active) setUser(response.data.user as AppUser);
        }
      } catch (error) {
        if (axios.isAxiosError(error) && [401, 403].includes(error.response?.status || 0)) {
          await clearToken();
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void restore();
    return () => { active = false; };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const response = await api.post("/auth/login", { email, password });
    await saveToken(response.data.token as string);
    setUser(response.data.user as AppUser);
  }, []);

  const signUp = useCallback(async (values: Record<string, unknown>) => {
    const response = await api.post("/auth/register", values);
    await saveToken(response.data.token as string);
    setUser(response.data.user as AppUser);
  }, []);

  const signOut = useCallback(async () => {
    await clearToken();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, signIn, signUp, signOut, refreshUser }), [user, loading, signIn, signUp, signOut, refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
