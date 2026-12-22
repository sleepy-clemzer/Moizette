import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export function UpdateBanner() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW: (_url, r) => setRegistration(r),
  });
  // Une appli installée reste ouverte des jours : on vérifie à chaque retour au premier plan.
  useEffect(() => {
    if (!registration) return;
    const check = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) registration.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [registration]);

  if (!needRefresh) return null;
  return (
    <div role="alert" className="sticky top-0 z-30 bg-noisette px-4 pt-[env(safe-area-inset-top)] text-sur-noisette">
      <div className="mx-auto flex max-w-lg items-center justify-between gap-3 py-1">
        <span className="font-semibold">Nouvelle version disponible</span>
        <button className="min-h-11 rounded-xl bg-sur-noisette px-4 font-semibold text-white" onClick={() => void updateServiceWorker(true)}>Recharger</button>
      </div>
    </div>
  );
}
