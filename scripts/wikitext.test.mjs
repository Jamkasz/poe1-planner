import { expect, test } from 'vitest';
import { stripWiki, splitList } from './wikitext.mjs';

test('links keep their label', () => {
  expect(stripWiki('+4 [[Might]] and [[Recovery Speed|Recover]]')).toBe('+4 Might and Recover');
});

test('bold, italics, html and templates are removed', () => {
  expect(stripWiki("'''Foe''' ''AoE''<br/>line {{poe1}} <span class=\"x\">ok</span>")).toBe(
    'Foe AoE\nline ok',
  );
});

test('template with a label keeps its last parameter', () => {
  expect(stripWiki('{{tooltip|Stunned|cannot act}}')).toBe('cannot act');
});

test('nested templates are expanded two levels deep', () => {
  expect(stripWiki('{{tooltip|{{poe1}}|x}}')).toBe('x');
});

test('splitList splits on commas and semicolons and trims', () => {
  expect(splitList('Lay on Hands, Zealous Focus;Faith')).toEqual(['Lay on Hands', 'Zealous Focus', 'Faith']);
  expect(splitList('')).toEqual([]);
});
