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

test('an inline damage reduction icon keeps its label', () => {
  expect(stripWiki('Foe AoE: -5 x16px|text-top|link=Damage Reduction|Damage Reduction (DR)')).toBe(
    'Foe AoE: -5 Damage Reduction (DR)',
  );
});

test('the Accurate Carnage line reads as plain text', () => {
  expect(stripWiki('+5 x16px|link=Accuracy|Accuracy')).toBe('+5 Accuracy');
});

test('every icon in a line loses its size, link and label parts', () => {
  expect(
    stripWiki(
      'Foe Target: 35-50 Raw Damage (+10 x16px|link=Accuracy|Accuracy vs x18px|link=Will|Will); ' +
        '+15% Melee x18px|link=Damage|Damage, -5 All x16px|link=Defense|Defenses for 10.0 sec',
    ),
  ).toBe(
    'Foe Target: 35-50 Raw Damage (+10 Accuracy vs Will); +15% Melee Damage, -5 All Defenses for 10.0 sec',
  );
});

test('icons written without spaces are still cleaned', () => {
  expect(stripWiki('vs x18px|link=Pierce|Piercex18px|link=Shock|Shock damage')).toBe(
    'vs PierceShock damage',
  );
});

test('an icon inside a link keeps the linked text', () => {
  expect(stripWiki('+8 Endurance vs [[18px|Fire damage]] and [[Might]]')).toBe(
    '+8 Endurance vs Fire damage and Might',
  );
});

test('non-breaking spaces become plain spaces', () => {
  expect(stripWiki('+10\u00a0Might &nbsp;+2')).toBe('+10 Might +2');
});
