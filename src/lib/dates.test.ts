import { expect, it } from 'vitest';
import { dayLabel, daysInMonth, isDay, monthLabel, ofMonth, shiftDay, shiftMonth, today } from './dates';

it('utilise le jour local, pas UTC', () => {
  expect(today(new Date(2026, 11, 22, 0, 30))).toBe('2026-12-22');
});
it('navigue entre les mois et les jours', () => {
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
  expect(daysInMonth('2028-02')).toBe(29);
});
it('écrit les dates en français', () => {
  expect(monthLabel('2026-12')).toBe('Décembre 2026');
  expect(dayLabel('2026-12-21', '2026-12-22')).toBe('Hier');
  expect(dayLabel('2026-12-15', '2026-12-22')).toBe('Mardi 15 décembre');
  expect(ofMonth('2026-04')).toBe('d’avril');
  expect(ofMonth('2026-12')).toBe('de décembre');
});
it('refuse les dates impossibles', () => {
  expect(isDay('2026-02-30')).toBe(false);
  expect(isDay('2026-2-3')).toBe(false);
  expect(isDay('2026-02-28')).toBe(true);
});
