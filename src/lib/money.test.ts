import { describe, expect, it } from 'vitest';
import { centsToInput, formatCents, parseAmount } from './money';

describe('parseAmount', () => {
  it.each([
    ['12', 1200],
    ['12,5', 1250],
    ['12.50', 1250],
    ['0,07', 7],
    [',5', 50],
    ['12,', 1200],
    ['19,99', 1999],
    ['1 234,56 €', 123456],
    ['1\u202f234,56\u00a0€', 123456],
    ['1.234,56', 123456],
    ['1,234.56', 123456],
    ['1.234', 123400],
    ['1.234.567', 123456700],
    ['-45,90', -4590],
    ['\u221245,90', -4590],
    ['45,90-', -4590],
    ['(45,90)', -4590],
    ['+10', 1000],
    ['-0', 0],
    ['12 EUR', 1200],
  ])('lit %s', (text, cents) => expect(parseAmount(text)).toBe(cents));

  it.each(['', '-', 'abc', '12,345,6', '1,2,3', '12,3456', '0,123', '--5', '12/05', '99999999999'])(
    'refuse « %s »',
    (text) => expect(parseAmount(text)).toBeNull(),
  );

  it('ne perd aucun centime', () => {
    for (let c = 0; c <= 20_000; c++) expect(parseAmount(centsToInput(c))).toBe(c);
  });
});

it('formate en euros à la française', () => {
  expect(formatCents(123456).replace(/\s/g, ' ')).toBe('1 234,56 €');
  expect(formatCents(-500).replace(/\s/g, ' ')).toBe('-5,00 €');
});
