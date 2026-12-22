import { addDays, addMonths, format, getDaysInMonth, isValid, parse } from 'date-fns';
import { fr } from 'date-fns/locale/fr';

const ISO_DAY = 'yyyy-MM-dd';
const ISO_MONTH = 'yyyy-MM';
const toDate = (day: string) => parse(day, ISO_DAY, new Date(2000, 0, 1));
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Jour local (et non UTC, qui décale d'un jour autour de minuit). */
export const today = (now = new Date()) => format(now, ISO_DAY);
export const monthOf = (day: string) => day.slice(0, 7);
export const currentMonth = (now = new Date()) => format(now, ISO_MONTH);
export const shiftDay = (day: string, by: number) => format(addDays(toDate(day), by), ISO_DAY);
export const shiftMonth = (month: string, by: number) => format(addMonths(toDate(`${month}-01`), by), ISO_MONTH);
/** Nombre de mois de `from` à `to` : 0 si c'est le même. */
export const monthsBetween = (from: string, to: string) =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5)) - Number(from.slice(5));
export const daysInMonth = (month: string) => getDaysInMonth(toDate(`${month}-01`));
export const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && isValid(toDate(text));

/** « Décembre 2026 » */
export const monthLabel = (month: string) => capitalize(format(toDate(`${month}-01`), 'LLLL yyyy', { locale: fr }));
/** « décembre » */
export const monthName = (month: string) => format(toDate(`${month}-01`), 'LLLL', { locale: fr });
/** « déc. » */
export const monthShort = (month: string) => format(toDate(`${month}-01`), 'LLL', { locale: fr });
/** « 22 déc. » */
export const dayShort = (day: string) => format(toDate(day), 'd LLL', { locale: fr });
/** « 22/12/2026 » */
export const dayNumeric = (day: string) => format(toDate(day), 'dd/MM/yyyy');

/** « Aujourd'hui », « Hier » ou « Mardi 22 décembre » (avec l'année si elle diffère). */
export function dayLabel(day: string, ref = today()): string {
  if (day === ref) return 'Aujourd’hui';
  if (day === shiftDay(ref, -1)) return 'Hier';
  if (day === shiftDay(ref, 1)) return 'Demain';
  return capitalize(format(toDate(day), day.slice(0, 4) === ref.slice(0, 4) ? 'EEEE d MMMM' : 'EEEE d MMMM yyyy', { locale: fr }));
}

/** « de décembre », « d’avril » */
export function ofMonth(month: string): string {
  const name = monthName(month);
  return /^[aeiouh]/i.test(name) ? `d’${name}` : `de ${name}`;
}
