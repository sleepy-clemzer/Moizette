import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

interface ToastOptions {
  message: string;
  action?: { label: string; run: () => void | Promise<void> };
}
const UNDO_MS = 5000;
const ToastContext = createContext<(t: ToastOptions) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<(ToastOptions & { id: number }) | null>(null);
  const nextId = useRef(0);
  const show = useCallback((t: ToastOptions) => setCurrent({ ...t, id: nextId.current++ }), []);

  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => setCurrent(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [current]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+9.5rem)] z-40 flex justify-center px-4"
      >
        {current && (
          <div
            key={current.id}
            className="anim-monte pointer-events-auto flex min-h-13 max-w-md items-center gap-2 rounded-2xl bg-foret py-1 pr-2 pl-4 text-sur-foret shadow-lg"
          >
            <span className="py-2">{current.message}</span>
            {current.action && (
              <button
                className="min-h-11 shrink-0 rounded-xl px-3 font-bold text-noisette"
                onClick={() => {
                  void current.action?.run();
                  setCurrent(null);
                }}
              >
                {current.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
