import { useState } from 'react';
import { cx } from '../../lib/utils';
import { CODE_LENGTH } from './lock';

/** Pavé à grosses touches : le code part tout seul au dernier chiffre. */
export function CodePad({ label, error, disabled = false, onCode }: { label: string; error: string; disabled?: boolean; onCode: (code: string) => Promise<void> }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const off = disabled || busy;

  async function press(digit: string) {
    if (off) return;
    const next = code + digit;
    setCode(next);
    if (next.length < CODE_LENGTH) return;
    setBusy(true);
    await onCode(next);
    setBusy(false);
    setCode('');
  }

  const key = 'grid h-16 place-items-center rounded-3xl bg-carte text-2xl font-semibold transition-transform active:scale-95 disabled:opacity-40';
  return (
    <div
      tabIndex={-1}
      data-autofocus
      className="mx-auto w-full max-w-72 outline-none"
      onKeyDown={(e) => {
        if (/^\d$/.test(e.key)) void press(e.key);
        if (e.key === 'Backspace') setCode((c) => c.slice(0, -1));
      }}
    >
      <p className="text-center text-xl font-bold">{label}</p>
      <div role="status" aria-label={`${code.length} chiffres saisis sur ${CODE_LENGTH}`} className="my-5 flex justify-center gap-4">
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <span key={i} className={cx('size-4 rounded-full border-2 border-texte', i < code.length && 'bg-texte')} />
        ))}
      </div>
      <p role="alert" className="mb-3 min-h-6 text-center font-semibold text-depasse">{error}</p>
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className={key} disabled={off} onClick={() => void press(d)}>{d}</button>
        ))}
        <span />
        <button type="button" className={key} disabled={off} onClick={() => void press('0')}>0</button>
        <button type="button" aria-label="Effacer le dernier chiffre" className={cx(key, 'bg-transparent')} disabled={off || !code} onClick={() => setCode((c) => c.slice(0, -1))}>⌫</button>
      </div>
    </div>
  );
}
