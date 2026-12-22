import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { APP } from '../../../app.config';
import { checkCode, eraseEverything, getLock, GRACE_MS, unlockWithBiometrics, type LockConfig } from './lock';
import { CodePad } from './CodePad';

type State = 'loading' | 'open' | 'covered' | 'locked';

/**
 * Au lancement, rien n'est affiché avant le déverrouillage. Au retour après une absence,
 * l'appli reste montée derrière l'écran de verrouillage pour ne pas perdre une saisie en cours.
 */
export function LockGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('loading');
  const [lock, setLock] = useState<LockConfig | null>(null);
  const [started, setStarted] = useState(false);
  const hiddenAt = useRef<number | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    void getLock().then((l) => {
      setLock(l);
      setState(l ? 'locked' : 'open');
      setStarted(!l);
    });
  }, []);

  useEffect(() => {
    const onVisibility = async () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current ??= Date.now();
        const l = await getLock();
        // Masque aussi l'aperçu du sélecteur d'applis, quand le système en laisse le temps.
        if (l && stateRef.current === 'open' && document.visibilityState === 'hidden') {
          setLock(l);
          setState('covered');
        }
        return;
      }
      const away = hiddenAt.current === null ? 0 : Date.now() - hiddenAt.current;
      hiddenAt.current = null;
      if (stateRef.current === 'locked' || stateRef.current === 'loading') return;
      const l = await getLock();
      setLock(l);
      setState(l && away >= GRACE_MS ? 'locked' : 'open');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const unlock = useCallback(() => {
    setState('open');
    setStarted(true);
  }, []);

  return (
    <>
      {started && children}
      {(state === 'locked' || state === 'covered') && lock && <LockScreen lock={lock} covered={state === 'covered'} onUnlock={unlock} />}
    </>
  );
}

function LockScreen({ lock, covered, onUnlock }: { lock: LockConfig; covered: boolean; onUnlock: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [waitUntil, setWaitUntil] = useState(0);
  const [forgot, setForgot] = useState(false);
  const { credentialId } = lock;

  // <dialog> modal : passe au-dessus de tout panneau déjà ouvert.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    if (!covered) dialog?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, [covered]);

  const biometrics = useCallback(async () => {
    if (credentialId && (await unlockWithBiometrics(credentialId))) onUnlock();
  }, [credentialId, onUnlock]);
  const asked = useRef(false);
  useEffect(() => {
    if (covered || asked.current) return;
    asked.current = true;
    void biometrics();
  }, [covered, biometrics]);

  useEffect(() => {
    if (!waitUntil) return;
    const timer = setTimeout(() => {
      setWaitUntil(0);
      setError('');
    }, waitUntil - Date.now());
    return () => clearTimeout(timer);
  }, [waitUntil]);

  async function tryCode(code: string) {
    const result = await checkCode(code);
    if (result.ok) return onUnlock();
    setError(result.waitMs ? `Trop d’essais. Réessaie dans ${Math.ceil(result.waitMs / 1000)} secondes.` : 'Ce n’est pas le bon code.');
    if (result.waitMs) setWaitUntil(Date.now() + result.waitMs);
  }

  return (
    <dialog
      ref={ref}
      aria-label="Application verrouillée"
      onCancel={(e) => e.preventDefault()}
      onClose={() => ref.current?.showModal()}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-fond"
    >
      <div className="mx-auto flex min-h-full max-w-sm flex-col items-center justify-center gap-6 px-5 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <img src="/icons/favicon.svg" alt="" className="size-16 rounded-3xl" />
        {covered ? null : forgot ? (
          <div className="space-y-4">
            <h1 className="text-xl font-bold">Code oublié</h1>
            <p>Le code ne peut pas être retrouvé. Pour continuer, il faut effacer {APP.name} sur cet appareil, puis restaurer ta dernière sauvegarde si tu en as une.</p>
            <button className="btn-danger w-full" onClick={() => void eraseEverything()}>Tout effacer définitivement</button>
            <button className="btn-second w-full" onClick={() => setForgot(false)}>Revenir au code</button>
          </div>
        ) : (
          <>
            <CodePad label="Entre ton code" error={error} disabled={waitUntil > 0} onCode={tryCode} />
            <div className="flex flex-col items-center">
              {credentialId && <button className="btn-second" onClick={() => void biometrics()}>Utiliser Face ID ou l’empreinte</button>}
              <button className="min-h-11 px-4 font-semibold text-lien underline underline-offset-4" onClick={() => setForgot(true)}>Code oublié ?</button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
