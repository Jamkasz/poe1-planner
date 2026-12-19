import { describe, it, expect } from 'vitest';
import { newCharacter } from '../rules/build';
import { emptyGear } from '../rules/gear';
import { attrInspectable, statInspectable } from './statInspect';

describe('stat/attribute card gear origin lines', () => {
  it('adds no gear origin lines when nothing is worn', () => {
    const c = newCharacter();
    const resCard = attrInspectable(c, 'res');
    expect(resCard.lines.some((l) => l.includes('From Argwes'))).toBe(false);
    expect(resCard.lines.some((l) => l.startsWith('Suppressed:'))).toBe(false);

    const willCard = statInspectable(c, 1, 'Will');
    expect(willCard.lines.some((l) => l.includes('Cloak of Protection'))).toBe(false);
    expect(willCard.lines.some((l) => l.startsWith('Suppressed:'))).toBe(false);
  });

  it('shows the winning gear item and combined total on the attribute card', () => {
    const c = newCharacter();
    const withHelm = {
      ...c,
      gear: { ...emptyGear(), body: { ...emptyGear().body, head: 8 } }, // Argwes Adra's Helm (Of Resolve 3)
    };
    const resCard = attrInspectable(withHelm, 'res');
    expect(resCard.lines).toContain('Total 15 (base 10, bonus +5)');
    expect(resCard.lines).toContain("From Argwes Adra's Helm: +3 Resolve");
  });

  it('shows a Suppressed line when a lower same-stat bonus is worn', () => {
    const c = newCharacter();
    const withBoth = {
      ...c,
      gear: {
        ...emptyGear(),
        body: {
          ...emptyGear().body,
          head: 8, // Argwes Adra's Helm (Of Resolve 3)
          neck: 3, // Amulet of Joka'te (Of Resolve 2)
        },
      },
    };
    const resCard = attrInspectable(withBoth, 'res');
    expect(resCard.lines).toContain("From Argwes Adra's Helm: +3 Resolve");
    expect(resCard.lines).toContain("Suppressed: +2 Resolve from Amulet of Joka'te (higher bonus active)");
  });

  it('shows direct defense bonuses on the derived stat card', () => {
    const c = newCharacter();
    const withCloak = {
      ...c,
      gear: { ...emptyGear(), body: { ...emptyGear().body, neck: 47 } }, // Cloak of Protection (+9 Fort/Ref/Will)
    };
    const willCard = statInspectable(withCloak, 1, 'Will');
    expect(willCard.lines).toContain('From Cloak of Protection: +9 Will');
  });
});
