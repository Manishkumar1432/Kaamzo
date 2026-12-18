import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

type AppRefreshContextValue = {
  refreshNonce: number;
  refreshAll: () => void;
};

const AppRefreshContext = createContext<AppRefreshContextValue | null>(null);

export function AppRefreshProvider({ children }: React.PropsWithChildren) {
  const [refreshNonce, setRefreshNonce] = useState(0);
  const refreshAll = useCallback(() => {
    setRefreshNonce((previous) => previous + 1);
  }, []);
  const value = useMemo(() => ({ refreshNonce, refreshAll }), [refreshNonce, refreshAll]);

  return (
    <AppRefreshContext.Provider value={value}>
      {children}
    </AppRefreshContext.Provider>
  );
}

export function useAppRefresh(): AppRefreshContextValue {
  const context = useContext(AppRefreshContext);
  if (!context) throw new Error("useAppRefresh must be used within AppRefreshProvider");
  return context;
}