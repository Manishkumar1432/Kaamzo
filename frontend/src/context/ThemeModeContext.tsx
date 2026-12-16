import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { ThemeMode } from "../theme";

type ThemeModeContextValue = {
  mode: ThemeMode;
  ready: boolean;
  toggleMode: () => Promise<void>;
};

const preferenceKey = "kaamzo_theme_mode";
const ThemeModeContext = createContext<ThemeModeContextValue | null>(null);

export function ThemeModeProvider({ children }: React.PropsWithChildren) {
  const [mode, setMode] = useState<ThemeMode>("light");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(preferenceKey)
      .then((savedMode) => {
        if (active && (savedMode === "light" || savedMode === "dark")) setMode(savedMode);
      })
      .catch((error: unknown) => {
        console.error("Could not load appearance preference", error);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => { active = false; };
  }, []);

  const toggleMode = useCallback(async () => {
    if (!ready) throw new Error("Appearance settings are still loading");
    const nextMode = mode === "light" ? "dark" : "light";
    await SecureStore.setItemAsync(preferenceKey, nextMode);
    setMode(nextMode);
  }, [mode, ready]);

  const value = useMemo(() => ({ mode, ready, toggleMode }), [mode, ready, toggleMode]);
  return <ThemeModeContext.Provider value={value}>{children}</ThemeModeContext.Provider>;
}

export function useThemeMode(): ThemeModeContextValue {
  const context = useContext(ThemeModeContext);
  if (!context) throw new Error("useThemeMode must be used within ThemeModeProvider");
  return context;
}
