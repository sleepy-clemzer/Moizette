import { beforeEach, expect, it } from 'vitest';
import { db } from '../../db/db';
import { checkCode, getLock, removeLock, setCode } from './lock';

beforeEach(() => db.meta.clear());

it('accepte le bon code et ne le stocke pas', async () => {
  await setCode('4821');
  expect(JSON.stringify(await db.meta.toArray())).not.toContain('4821');
  expect(await checkCode('0000')).toEqual({ ok: false, waitMs: 0 });
  expect(await checkCode('4821')).toEqual({ ok: true });
  await removeLock();
  expect(await getLock()).toBeNull();
});

it('impose une pause après cinq erreurs, même avec le bon code', async () => {
  await setCode('4821');
  const now = 1_000_000;
  for (let i = 0; i < 4; i++) expect(await checkCode('1111', now)).toEqual({ ok: false, waitMs: 0 });
  expect(await checkCode('1111', now)).toEqual({ ok: false, waitMs: 30_000 });
  expect(await checkCode('4821', now + 1000)).toEqual({ ok: false, waitMs: 29_000 });
  expect(await checkCode('4821', now + 30_000)).toEqual({ ok: true });
});
