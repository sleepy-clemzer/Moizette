const EUR = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const EUR_ROUND = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

/** Au-delà, la saisie est considérée comme une erreur (10 millions d'euros). */
export const MAX_CENTS = 1_000_000_000;

// L'espace fine des milliers est presque invisible dans la police de l'appli.
const widen = (text: string) => text.replace(/\u202f/g, '\u00a0');

export const formatCents = (cents: number) => widen(EUR.format(cents / 100));

/** Pour les axes et résumés, sans les centimes. */
export const formatCentsRound = (cents: number) => widen(EUR_ROUND.format(cents / 100));

/** Valeur à placer dans un champ : `1250` donne `12,50`, `1200` donne `12`. */
export function centsToInput(cents: number): string {
  const units = Math.trunc(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? String(units) : `${units},${String(rest).padStart(2, '0')}`;
}

/**
 * Convertit un texte en centimes, sans jamais passer par un float.
 * Accepte « 12,5 », « 1 234,56 € », « 1.234,56 », « 1,234.56 », « -45 », « (45,90) ».
 * Renvoie null si le texte n'est pas un montant.
 */
export function parseAmount(text: string): number | null {
  let s = text.replace(/[\s\u00a0\u202f']/g, '').replace(/€|eur(os?)?/gi, '').replace(/\u2212/g, '-');
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  const sign = /^([+-])?(.*?)([+-])?$/.exec(s);
  if (!sign || (sign[1] && sign[3])) return null;
  if ((sign[1] ?? sign[3]) === '-') negative = !negative;
  s = sign[2] ?? '';

  const decimalAt = decimalIndex(s);
  const whole = decimalAt === -1 ? s : s.slice(0, decimalAt);
  const decimals = decimalAt === -1 ? '' : s.slice(decimalAt + 1);
  if (!/^\d*$/.test(decimals) || decimals.length > 2) return null;
  // Les séparateurs de milliers restants doivent isoler des groupes de trois chiffres.
  if (!/^(\d*|\d{1,3}([.,]\d{3})+)$/.test(whole)) return null;
  const digits = whole.replace(/[.,]/g, '');
  if (digits === '' && decimals === '') return null;

  const cents = Number(digits || '0') * 100 + Number(decimals.padEnd(2, '0') || '0');
  if (cents > MAX_CENTS) return null;
  return negative && cents !== 0 ? -cents : cents;
}

function decimalIndex(s: string): number {
  const last = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  if (last === -1) return -1;
  const separators = s.replace(/\d/g, '');
  const mixed = separators.includes(',') && separators.includes('.');
  // « 1.234 » ou « 1.234.567 » : milliers. « 1.234,56 » : le dernier séparateur est décimal.
  const looksThousands = s.length - last - 1 === 3 && last > 0 && s.slice(0, last) !== '0';
  if (!mixed && (separators.length > 1 || looksThousands)) return -1;
  return last;
}
