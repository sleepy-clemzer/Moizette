import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { Screen } from '../../components/ui';
import { CodePad } from './CodePad';
import { canLock, checkCode, disableBiometrics, enableBiometrics, getLock, hasBiometrics, removeLock, setCode } from './lock';

type Flow = 'create' | 'change' | 'remove' | null;

export function LockSettings() {
  const toast = useToast();
  const state = useLiveQuery(async () => ({ lock: await getLock() }));
  const [biometrics, setBiometrics] = useState(false);
  const [flow, setFlow] = useState<Flow>(null);
  useEffect(() => void hasBiometrics().then(setBiometrics), []);
  const lock = state?.lock;

  async function toggleBiometrics() {
    if (lock?.credentialId) {
      await disableBiometrics();
      toast({ message: 'Face ID ou empreinte désactivé' });
    } else {
      toast({ message: (await enableBiometrics()) ? 'Face ID ou empreinte activé' : 'Activation annulée : le code reste valable' });
    }
  }

  return (
    <Screen title="Verrouillage" back="#/reglages">
      <div className="space-y-4">
        <p>Demande un code à l’ouverture, et au retour après plus d’une minute d’absence.</p>
        <p className="text-doux">Le verrou protège des regards. Il ne chiffre pas tes données : garde aussi un code sur ton téléphone.</p>
        {!canLock() ? (
          <p className="carte p-4 font-semibold">Le verrouillage demande une adresse sécurisée (https).</p>
        ) : state && !lock ? (
          <button className="btn-principal w-full" onClick={() => setFlow('create')}>Créer un code</button>
        ) : lock ? (
          <div className="flex flex-col gap-2">
            {biometrics && (
              <button role="switch" aria-checked={Boolean(lock.credentialId)} className="carte ligne justify-between font-semibold" onClick={() => void toggleBiometrics()}>
                Face ID ou empreinte
                <span aria-hidden="true" className={`flex h-8 w-14 rounded-full p-1 ${lock.credentialId ? 'justify-end bg-ok' : 'bg-creux'}`}><span className="size-6 rounded-full bg-carte" /></span>
              </button>
            )}
            <button className="btn-second" onClick={() => setFlow('change')}>Changer le code</button>
            <button className="btn-danger" onClick={() => setFlow('remove')}>Désactiver le verrouillage</button>
          </div>
        ) : null}
      </div>
      {flow && (
        <CodeFlow
          flow={flow}
          onClose={() => setFlow(null)}
          onDone={() => {
            toast({ message: flow === 'remove' ? 'Verrouillage désactivé' : 'Code enregistré' });
            setFlow(null);
          }}
        />
      )}
    </Screen>
  );
}

function CodeFlow({ flow, onClose, onDone }: { flow: Exclude<Flow, null>; onClose: () => void; onDone: () => void }) {
  const [step, setStep] = useState<'current' | 'new' | 'confirm'>(flow === 'create' ? 'new' : 'current');
  const [first, setFirst] = useState('');
  const [error, setError] = useState('');

  async function onCode(code: string) {
    setError('');
    if (step === 'current') {
      const result = await checkCode(code);
      if (!result.ok) return setError(result.waitMs ? `Trop d’essais. Réessaie dans ${Math.ceil(result.waitMs / 1000)} secondes.` : 'Ce n’est pas le bon code.');
      if (flow === 'remove') {
        await removeLock();
        return onDone();
      }
      return setStep('new');
    }
    if (step === 'new') {
      setFirst(code);
      return setStep('confirm');
    }
    if (code !== first) {
      setStep('new');
      return setError('Les deux codes sont différents. Recommence.');
    }
    await setCode(code);
    onDone();
  }

  const label = { current: 'Entre ton code actuel', new: 'Choisis un code à 4 chiffres', confirm: 'Confirme ce code' }[step];
  return (
    <Sheet label={label} onClose={onClose}>
      <CodePad key={step} label={label} error={error} onCode={onCode} />
      {step === 'new' && <p className="mt-4 text-center text-sm text-doux">Retiens-le bien : personne ne peut le retrouver à ta place.</p>}
      <button className="btn-second mt-4 w-full" onClick={onClose}>Annuler</button>
    </Sheet>
  );
}
