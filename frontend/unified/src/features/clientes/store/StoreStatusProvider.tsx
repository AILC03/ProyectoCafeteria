import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { fetchStoreStatus, type StoreStatus } from './storeApi';

type StoreStatusContextValue = {
  status: StoreStatus | null;
  refresh: () => void;
};

const StoreStatusContext = createContext<StoreStatusContextValue>({ status: null, refresh: () => {} });

/** Estado público del horario; un fallo no bloquea por sí solo: el backend decide al crear. */
export function StoreStatusProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<StoreStatus | null>(null);
  const request = useRef(0);

  const refresh = useCallback(() => {
    const current = ++request.current;
    const controller = new AbortController();
    void fetchStoreStatus(controller.signal)
      .then((next) => { if (current === request.current) setStatus(next); })
      .catch(() => { /* conservar el último estado conocido */ });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const abort = refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => { abort(); window.clearInterval(timer); };
  }, [refresh]);

  return <StoreStatusContext.Provider value={{ status, refresh }}>{children}</StoreStatusContext.Provider>;
}

export function useStoreStatus(): StoreStatusContextValue {
  return useContext(StoreStatusContext);
}
