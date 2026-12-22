import type { ComponentProps } from 'react';

/** Champ de montant : clavier numérique natif, deux décimales au plus. */
export function AmountInput({ value, onValue, ...props }: Omit<ComponentProps<'input'>, 'value' | 'onChange'> & { value: string; onValue: (text: string) => void }) {
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      enterKeyHint="done"
      {...props}
      value={value}
      onChange={(e) => {
        const text = e.target.value.replace(/\s/g, '').replace('.', ',');
        if (/^\d{0,7}(,\d{0,2})?$/.test(text)) onValue(text);
      }}
    />
  );
}
