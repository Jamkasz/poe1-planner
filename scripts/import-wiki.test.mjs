import { expect, test } from 'vitest';
import { emblemsToFetch, formatUses, isEmblemImage } from './import-wiki.mjs';

test('uses keeps the wiki word, and a blank restoration keeps the bare count', () => {
  expect(formatUses('3', 'Encounter')).toBe('3 per encounter');
  expect(formatUses('3', '')).toBe('3');
  expect(formatUses('', 'Encounter')).toBe('');
});

test('emblems already on disk are never fetched again', () => {
  const entries = [{ icon: 'Culture_Aedyr.png' }, { icon: 'Background_hunter.png' }];
  const onDisk = new Set(['Culture_Aedyr.png', 'Background_hunter.png']);
  expect(emblemsToFetch(entries, onDisk)).toEqual([]);
  expect(emblemsToFetch(entries, new Set())).toEqual(entries);
  expect(emblemsToFetch([{ icon: '' }], new Set())).toEqual([]);
});

test('only PNG or WebP bytes count as an emblem, never an HTML challenge page', () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
  const html = new TextEncoder().encode('<!DOCTYPE html><title>Just a moment...</title>');
  expect(isEmblemImage(png)).toBe(true);
  expect(isEmblemImage(webp)).toBe(true);
  expect(isEmblemImage(html)).toBe(false);
  expect(isEmblemImage(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]))).toBe(false);
});
