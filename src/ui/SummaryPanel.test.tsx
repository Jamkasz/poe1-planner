// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { DATA } from '../data';
import App from './App';

function fakeMatchMedia(matchesPhone: boolean) {
  const original = window.matchMedia;
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: matchesPhone && query === '(max-width: 720px)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
  return () => {
    if (original) Object.defineProperty(window, 'matchMedia', { value: original, configurable: true });
    else Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true });
  };
}

function setup() {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

function summary() {
  return screen.getByRole('region', { name: 'Build summary' });
}

function row(number: number) {
  // Rows are in level order, so the nth button of the summary is level n.
  return within(summary()).getAllByRole('button')[number - 1]!;
}

/** The name a pressable row carries on its lines: the picks it holds and the race's passive. */
function rowName(level: number) {
  return `Level ${level}, ` + lineTexts(level).join(', ');
}

async function chooseClass(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByLabelText('Class'));
  await user.click(screen.getByRole('option', { name }));
}

function stripButton(level: number) {
  const group = screen.getByRole('group', { name: 'Choose a level' });
  return within(group)
    .getAllByRole('button')
    .find((button) => button.textContent?.trim() === String(level))!;
}

describe('SummaryPanel', () => {
  test('on a phone there is exactly one summary, inside the Levels region after Notes', () => {
    const restore = fakeMatchMedia(true);
    try {
      setup();

      const regions = screen.getAllByRole('region', { name: 'Build summary' });
      expect(regions).toHaveLength(1);

      const levels = screen.getByRole('region', { name: 'Levels' });
      expect(levels.contains(regions[0]!)).toBe(true);

      const notes = screen.getByLabelText('Notes');
      // The summary follows the Notes block in the page order.
      expect(notes.compareDocumentPosition(regions[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(within(regions[0]!).getAllByRole('button')).toHaveLength(16);
    } finally {
      restore();
    }
  });

  test('on a desktop there is exactly one summary, outside the Levels region', () => {
    const restore = fakeMatchMedia(false);
    try {
      setup();

      const regions = screen.getAllByRole('region', { name: 'Build summary' });
      expect(regions).toHaveLength(1);

      const levels = screen.getByRole('region', { name: 'Levels' });
      expect(levels.contains(regions[0]!)).toBe(false);
      expect(within(regions[0]!).getAllByRole('button')).toHaveLength(16);
    } finally {
      restore();
    }
  });

  test('a Fighter with a level 5 pick shows no Abilities list at level 2', async () => {
    const user = setup();
    await chooseClass(user, /Fighter/);

    // Spend level 1's pick, take one at level 5, then come back to level 2, which offers none.
    await user.click(screen.getByRole('button', { name: 'Pick Disciplined Barrage' }));
    await user.click(stripButton(5));
    const level5 = within(screen.getByRole('region', { name: 'Levels' }))
      .getAllByRole('button', { name: /^Pick / })
      .find((button) => button.closest('section')?.querySelector('h3')?.textContent?.startsWith('Abilities'))!;
    await user.click(level5);
    await user.click(stripButton(2));

    expect(screen.queryByRole('heading', { name: /^Abilities/ })).not.toBeInTheDocument();
  });

  test('on a phone, a summary row scrolls the level page into view and keeps focus on the row', async () => {
    const restore = fakeMatchMedia(true);
    const scrolled: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this);
    };
    try {
      const user = setup();

      await user.click(row(9));

      expect(scrolled).toHaveLength(1);
      expect(scrolled[0]).toBe(screen.getByRole('region', { name: 'Levels' }));
      expect(row(9)).toHaveFocus();
      expect(stripButton(9)).toHaveAttribute('aria-pressed', 'true');
    } finally {
      Element.prototype.scrollIntoView = original;
      restore();
    }
  });

  test('on a desktop, a summary row does not scroll the page', async () => {
    const restore = fakeMatchMedia(false);
    const scrolled: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this);
    };
    try {
      const user = setup();

      await user.click(row(9));

      expect(scrolled).toHaveLength(0);
      expect(stripButton(9)).toHaveAttribute('aria-pressed', 'true');
    } finally {
      Element.prototype.scrollIntoView = original;
      restore();
    }
  });

  test('summary lists a pick under its level and clicking a row selects that level', async () => {
    const user = setup();
    await chooseClass(user, /Wizard/);

    // A wizard's level 1 pick list leads with these four spells.
    const spells = DATA.abilities.filter(
      (item) =>
        item.classId === DATA.classes.find((klass) => klass.key === 'wizard')!.id &&
        item.tier === 1 &&
        item.learn === 'pick',
    );
    const first = spells[0]!;
    await user.click(screen.getByRole('button', { name: `Pick ${first.name}` }));

    // The level 1 row names the pick with the singular class noun. The visible text is the name:
    // screen readers get the level number and every line, including the class's grant and the race.
    expect(row(1)).toHaveAccessibleName(rowName(1));
    expect(rowName(1)).toContain(`Level 1, Spell: ${first.name}`);
    expect(row(1)).toHaveAttribute('aria-pressed', 'true');

    await user.click(stripButton(5));
    expect(row(5)).toHaveAttribute('aria-pressed', 'true');
    expect(row(1)).toHaveAttribute('aria-pressed', 'false');

    // Every row is a button, and clicking one selects that level and keeps focus on the row.
    await user.click(row(1));
    expect(stripButton(1)).toHaveAttribute('aria-pressed', 'true');
    expect(row(1)).toHaveFocus();
  });

  test('a skill raised at level 2 shows as Athletics +1', async () => {
    const user = setup();
    await user.click(stripButton(2));
    await user.click(screen.getByRole('button', { name: 'Increase Athletics' }));

    const lines = within(row(2))
      .getAllByText(/^[A-Z][^]*$/)
      .map((element) => element.textContent?.trim());
    expect(lines).toContain('Athletics +1');
    expect(within(row(2)).queryByText('-')).not.toBeInTheDocument();
  });

  test('two Athletics ranks at one level show as Athletics +2 once', async () => {
    const user = setup();
    await user.click(stripButton(2));
    await user.click(screen.getByRole('button', { name: 'Increase Athletics' }));
    await user.click(screen.getByRole('button', { name: 'Increase Athletics' }));

    const athletics = within(row(2))
      .getAllByText(/^Athletics/)
      .map((element) => element.textContent?.trim());
    expect(athletics).toEqual(['Athletics +2']);
  });

  test('an untouched level shows a dash and is still a working button', async () => {
    const user = setup();

    expect(within(row(9)).getByText('-')).toBeInTheDocument();

    await user.click(row(9));
    expect(stripButton(9)).toHaveAttribute('aria-pressed', 'true');
  });

  test('the level 1 row of a Barbarian lists its pick with the class noun', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));

    // The row also carries the class's own grant and the race's passive; see the Granted and
    // Racial tests below for their order.
    expect(row(1)).toHaveAccessibleName('Level 1, Ability: Frenzy, Granted: Carnage, Racial: Fighting Spirit');
  });
});

// --- Slice 6 addition: icons, line hover, order, Granted and racial lines ---

function details() {
  return screen.getByRole('region', { name: 'Entry details' });
}

/** The visible line spans of a row, in order, with any icon they carry. */
function lineSpans(level: number) {
  return [...row(level).querySelectorAll('.lines > .ln')];
}

function lineTexts(level: number) {
  return lineSpans(level).map((span) => span.querySelector('.txt')?.textContent);
}

function iconOf(element: Element) {
  return element.querySelector('.ico');
}

describe('SummaryPanel icons', () => {
  test('a pick line carries a 24 px icon and a skill line and the dash carry none', async () => {
    const user = setup();
    await user.click(stripButton(2));
    await user.click(screen.getByRole('button', { name: 'Increase Athletics' }));

    const skills = lineSpans(2);
    expect(lineTexts(2)).toEqual(['Athletics +1']);
    expect(iconOf(skills[0]!)).toBeNull();

    await user.click(stripButton(5));
    const dash = row(5).querySelector('.lines > .dim');
    expect(dash?.textContent).toBe('-');
    expect(iconOf(row(5))).toBeNull();

    await user.click(stripButton(1));
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
    const frenzy = lineSpans(1).find((span) => span.querySelector('.txt')?.textContent === 'Ability: Frenzy')!;
    expect(iconOf(frenzy)?.className).toContain('ico-24');
    // The line also sits under the row's aria-hidden block, whose words the button's name carries.
    expect(frenzy.closest('.lines')).toHaveAttribute('aria-hidden', 'true');
  });

  test('the icons stay out of the row name', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));

    expect(row(1)).toHaveAccessibleName(rowName(1));
    expect(rowName(1)).toBe('Level 1, Ability: Frenzy, Granted: Carnage, Racial: Fighting Spirit');
  });
  test('a Chanter row carries one icon per phrase line', async () => {
    const user = setup();
    await chooseClass(user, /Chanter/);
    // A chanter takes two invocations at level 1, and they are the page's own Phrases list.
    const phrasesSection = within(screen.getByRole('region', { name: 'Levels' }))
      .getAllByRole('button', { name: /^Pick / })
      .filter((button) => button.closest('section')?.querySelector('h3')?.textContent?.startsWith('Phrases'));
    expect(phrasesSection.length).toBeGreaterThanOrEqual(2);
    await user.click(phrasesSection[0]!);
    await user.click(phrasesSection[1]!);

    const phrases = lineSpans(1).filter((span) => span.querySelector('.txt')?.textContent?.startsWith('Phrase: ') || span.querySelector('.txt')?.textContent?.startsWith('Invocation: '));
    expect(phrases).toHaveLength(2);
    for (const span of phrases) expect(iconOf(span)).not.toBeNull();
    // A second invocation keeps its own icon, not the first one's.
    expect(phrases[0]!.querySelector('img')?.getAttribute('src')).not.toBe(
      phrases[1]!.querySelector('img')?.getAttribute('src'),
    );
  });
});

// In this environment a React update triggered from a plain DOM event is not applied until the
// next tick, so these tests wait one tick after such an event before reading the screen.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));


describe('SummaryPanel hover', () => {
  test('hovering a line shows that entry and moving off closes the card', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
    await user.click(stripButton(8));
    await user.hover(row(9));
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();

    const line = (text: string) => lineSpans(1).find((span) => span.querySelector('.txt')?.textContent === text)!;
    fireEvent.mouseOver(line('Ability: Frenzy'));
    await settle();
    expect(within(details()).getByRole('heading', { name: 'Frenzy' })).toBeInTheDocument();

    // Off the lines to a gap between rows: no entry.
    await user.hover(summary().querySelector('.sumlist')!);
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();

    // The line span is rebuilt by each re-render, so it is found again rather than kept.
    fireEvent.mouseOver(line('Ability: Frenzy'));
    await settle();
    expect(within(details()).getByRole('heading', { name: 'Frenzy' })).toBeInTheDocument();

    // Leaving the summary entirely, by a click inside the page, clears it too.
    await user.click(stripButton(9));
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
  });

  test('the summary heading is no entry', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
    await user.click(stripButton(8));
    await user.hover(row(9));

    fireEvent.mouseOver(
      lineSpans(1).find((span) => span.querySelector('.txt')?.textContent === 'Ability: Frenzy')!,
    );
    await settle();
    expect(within(details()).getByRole('heading', { name: 'Frenzy' })).toBeInTheDocument();

    await user.hover(summary().querySelector('h2')!);
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
  });

  test('a skill line previews nothing, even inside its row', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
    await user.click(stripButton(8));
    await user.click(stripButton(2));
    await user.click(screen.getByRole('button', { name: 'Increase Athletics' }));
    await user.hover(row(9));
    // A row with only a skill line: hovering it shows nothing.
    await user.hover(row(2));
    expect(within(details()).queryByRole('heading', { name: 'Athletics' })).not.toBeInTheDocument();
  });

  test('hovering a second line on the same row replaces the first', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
    await user.click(stripButton(8));
    await user.hover(row(9));

    const line = (text: string) => lineSpans(1).find((span) => span.querySelector('.txt')?.textContent === text)!;
    fireEvent.mouseOver(line('Ability: Frenzy'));
    await settle();
    expect(within(details()).getByRole('heading', { name: 'Frenzy' })).toBeInTheDocument();

    // Each preview re-renders the row, so the next line is looked up again, never held across it.
    fireEvent.mouseOver(line('Granted: Carnage'));
    await settle();
    expect(within(details()).getByRole('heading', { name: 'Carnage' })).toBeInTheDocument();
    expect(within(details()).queryByRole('heading', { name: 'Frenzy' })).not.toBeInTheDocument();
  });

  test('the phone copy previews nothing: hovering a pick line then a skill line shows no entry', async () => {
    // At 720 px and narrower the summary moves into the level page, beside no detail panel. The
    // phone copy takes no hover handlers at all, so a pointer over it never reaches the desktop
    // copy's preview and the detail box keeps its hint.
    const restore = fakeMatchMedia(true);
    try {
      const user = setup();
      await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
      await user.click(stripButton(2));
      await user.click(screen.getByRole('button', { name: 'Increase Athletics' }));

      fireEvent.mouseOver(
        lineSpans(1).find((span) => span.querySelector('.txt')?.textContent === 'Ability: Frenzy')!,
      );
      await settle();
      expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();

      fireEvent.mouseOver(lineSpans(2).find((span) => span.querySelector('.txt')?.textContent === 'Athletics +1')!);
      await settle();
      expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    } finally {
      restore();
    }
  });

  test('a real tap on a phone row line previews nothing and still selects the level', async () => {
    // Probe's case: at phone width a tap anywhere on a row, lines included, selects that level. It
    // must not leave an entry in the inline detail box, as a desktop copy's hover would. A real
    // tap arrives as pointerover then pointerdown, mousedown, mouseover, mouseup, click, so the
    // hover the browser raises first is sent here too.
    const restore = fakeMatchMedia(true);
    try {
      const user = setup();
      // On a phone the first tap previews the option and the second commits it.
      await user.click(screen.getByLabelText('Class'));
      await user.click(screen.getByRole('option', { name: /Chanter/ }));
      await user.click(screen.getByRole('option', { name: /Chanter/ }));
      // A chanter picks two invocations at level 1, and they are the page's own Phrases list.
      const phrasesSection = within(screen.getByRole('region', { name: 'Levels' }))
        .getAllByRole('button', { name: /^Pick / })
        .filter((button) => button.closest('section')?.querySelector('h3')?.textContent?.startsWith('Phrases'));
      await user.click(phrasesSection[0]!);
      await user.click(stripButton(3));

      const isInvocation = (span: Element) =>
        /^(Phrase|Invocation): /.test(span.querySelector('.txt')?.textContent ?? '');
      const invocation = lineSpans(1).find(isInvocation)!;
      // jsdom has no scrolling, so the phone jump the row still makes is stubbed for this test.
      const levelPage = document.querySelector('.panel[aria-label="Levels"]') as HTMLElement;
      levelPage.scrollIntoView = () => {};

      // The copy above 720 px is no longer rendered at phone width, but a copy left on the page by
      // a resize would still be React's own and would hear whatever reaches its lines.
      const copies = [...screen.queryAllByRole('region', { name: 'Build summary', hidden: true })];
      const desktopCopy = copies.find((region) => region.classList.contains('panel'));

      fireEvent.mouseOver(invocation);
      await settle();
      fireEvent.mouseDown(invocation);
      fireEvent.mouseUp(invocation);
      await user.click(invocation);
      await settle();

      expect(stripButton(1)).toHaveAttribute('aria-pressed', 'true');
      // The pointer the tap planted leaves no entry behind.
      expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
      // The phone copy is the only one at this width, so no second copy hides behind it.
      expect(copies).toHaveLength(1);
      expect(desktopCopy).toBeUndefined();
    } finally {
      restore();
    }
  });

  test('at phone width there is one summary copy and it previews nothing', async () => {
    // At phone width the stylesheet hides .col.right and App renders no desktop copy, so the page
    // holds the phone copy alone. A click on the page still sends the row a mouseover first, and
    // that must not pin an entry in the detail box.
    const restore = fakeMatchMedia(true);
    try {
      const user = setup();
      await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
      await user.click(stripButton(8));
      await user.hover(row(9));
      // jsdom has no scrolling; the phone row's jump is stubbed.
      (document.querySelector('.panel[aria-label="Levels"]') as HTMLElement).scrollIntoView = () => {};
      fireEvent.mouseOver(row(1));
      await settle();
      fireEvent.click(row(1));
      await settle();

      // One copy on the page, and it is the phone one inside the level page.
      expect(screen.getAllByRole('region', { name: 'Build summary', hidden: true })).toHaveLength(1);
      const levels = screen.getByRole('region', { name: 'Levels' });
      expect(within(levels).getByRole('region', { name: 'Build summary', hidden: true })).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    } finally {
      restore();
    }
  });

  test('a click at desktop width selects the level and changes nothing else', async () => {
    // A click on a line selects that level. The preview it shows is the travel's, which the browser
    // sends before the press: the click itself neither adds nor removes one.
    const restore = fakeMatchMedia(false);
    try {
      const user = setup();
      await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
      fireEvent.mouseOver(lineSpans(1).find((span) => span.querySelector('.txt')?.textContent === 'Granted: Carnage')!);
      await settle();
      expect(within(details()).getByRole('heading', { name: 'Carnage' })).toBeInTheDocument();

      // A press on the row's frame, away from any line: no entry changes, and the row is a button.
      fireEvent.mouseDown(row(3).querySelector('.num')!);
      fireEvent.mouseUp(row(3).querySelector('.num')!);
      fireEvent.click(row(3));
      await settle();

      expect(stripButton(3)).toHaveAttribute('aria-pressed', 'true');
      expect(within(details()).getByRole('heading', { name: 'Carnage' })).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  test('moving the pointer onto a line previews it and moving off closes the card', async () => {
    // A move, as a mouse sends while it travels (no button held): the line takes the preview.
    const restore = fakeMatchMedia(false);
    try {
      const user = setup();
      await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
      await user.click(stripButton(8));
      fireEvent.mouseOver(
        lineSpans(1).find((span) => span.querySelector('.txt')?.textContent === 'Granted: Carnage')!,
      );
      await settle();
      expect(within(details()).getByRole('heading', { name: 'Carnage' })).toBeInTheDocument();

      fireEvent.mouseOver(summary().querySelector('.sumlist')!);
      await settle();
      expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    } finally {
      restore();
    }
  });

  test('a resize from desktop to phone drops the preview the desktop copy was showing', async () => {
    // Sieve's check: the copy that goes away clears the box on unmount, so no entry stays pinned
    // under the phone copy that replaces it. The app follows the media query's change event.
    let phone = false;
    const listeners = new Set<() => void>();
    const original = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: phone && query === '(max-width: 720px)',
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
        dispatchEvent: () => false,
      }),
    });
    try {
      const user = setup();
      await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
      await user.click(stripButton(8));
      fireEvent.mouseOver(
        lineSpans(1).find((span) => span.querySelector('.txt')?.textContent === 'Granted: Carnage')!,
      );
      await settle();
      expect(within(details()).getByRole('heading', { name: 'Carnage' })).toBeInTheDocument();

      // The screen narrows under 720 px: the desktop copy unmounts and the phone one takes its place.
      phone = true;
      for (const listener of listeners) listener();
      await settle();

      expect(screen.getAllByRole('region', { name: 'Build summary', hidden: true })).toHaveLength(1);
      expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    } finally {
      Object.defineProperty(window, 'matchMedia', { value: original, configurable: true });
    }
  });

  test('focus alone previews nothing, and the lines are not extra focus stops', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
    await user.click(stripButton(8));
    // The list starts on no entry, and focusing a row adds none.
    await user.hover(summary().querySelector('.sumlist')!);
    row(1).focus();

    expect(row(1)).toHaveFocus();
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    // The lines are plain spans: no focus stop, and no control inside the row's button.
    expect(row(1).querySelectorAll('.lines button, .lines [tabindex]')).toHaveLength(0);
  });
});

describe('SummaryPanel Granted and racial lines', () => {
  test('a Barbarian level 1 row shows Granted: Carnage after its pick', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));

    const texts = lineTexts(1);
    expect(texts.indexOf('Granted: Carnage')).toBe(texts.indexOf('Ability: Frenzy') + 1);
  });

  test('a Human shows Racial: Fighting Spirit at level 1 only', () => {
    // Rendered directly: this test reads the screen and sets up no clicks.
    render(<App />);

    const human = DATA.races.find((race) => race.name === 'Human')!;
    const texts = lineTexts(1);
    expect(texts).toContain(`Racial: ${human.abilityName}`);
    // After Granted, before anything a Talent line would take.
    expect(texts.indexOf(`Racial: ${human.abilityName}`)).toBeGreaterThan(texts.indexOf('Granted: Carnage'));

    for (const level of [2, 3, 16]) {
      expect(lineTexts(level).some((text) => text?.startsWith('Racial: '))).toBe(false);
    }
  });

  test('a race change updates the racial line', async () => {
    const user = setup();
    await user.click(screen.getByLabelText('Race'));
    // The Race list names its options by id; the row text shows the race's passive.
    const other = DATA.races.find((race) => race.playable && race.name !== 'Human' && race.abilityName !== '')!;
    await user.click(document.getElementById(`character-race-option-${other.id}`)!);

    expect(lineTexts(1)).toContain(`Racial: ${other.abilityName}`);
  });

  test('a granted line previews its ability', async () => {
    const user = setup();
    // Level 9 has no line of its own, so hovering its row starts the summary on no entry.
    await user.hover(row(9));
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();

    fireEvent.mouseOver(
      lineSpans(1).find((span) => span.querySelector('.txt')?.textContent === 'Granted: Carnage')!,
    );
    await settle();
    expect(within(details()).getByRole('heading', { name: 'Carnage' })).toBeInTheDocument();
  });

  test('a racial line previews the race ability, its text and its attribute bonus', async () => {
    const user = setup();
    // Level 9 has no line of its own, so hovering its row starts the summary on no entry.
    await user.hover(row(9));
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();

    const human = DATA.races.find((race) => race.name === 'Human')!;
    const line = (text: string) => lineSpans(1).find((span) => span.querySelector('.txt')?.textContent === text)!;
    fireEvent.mouseOver(line(`Racial: ${human.abilityName}`));
    await settle();

    const box = details();
    expect(within(box).getByRole('heading', { name: human.abilityName })).toBeInTheDocument();
    expect(within(box).getByText(human.abilityText)).toBeInTheDocument();
    // The race's own bonus lines, spelled as the character panel spells them.
    expect(within(box).getByText('+1 Might')).toBeInTheDocument();
    expect(within(box).getByText('+1 Resolve')).toBeInTheDocument();
    // The data carries no wiki page for a race, so the box shows no Wiki link.
    expect(within(box).queryByRole('link', { name: 'Wiki' })).toBeNull();

    // Off the lines to a gap between rows: no entry.
    await user.hover(summary().querySelector('.sumlist')!);
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
  });

  test('a Druid at level 3 lists one Granted line per tier spell the page shows', async () => {
    const user = setup();
    await chooseClass(user, /Druid/);
    await user.click(stripButton(3));

    const page = screen.getByRole('region', { name: 'Granted at this level' });
    const shown = within(page)
      .getAllByRole('listitem')
      .map((item) => item.querySelector('.pnm')?.textContent);

    const granted = lineTexts(3)
      .filter((text) => text?.startsWith('Granted: '))
      .map((text) => text!.slice('Granted: '.length));

    // The row and the level page can never disagree: same spells, same order.
    expect(shown.length).toBeGreaterThan(1);
    expect(granted).toEqual(shown);
    // A form is never a line of its own.
    expect(granted.some((name) => /Spiritshift/i.test(name!))).toBe(false);
  });
});

describe('SummaryPanel order', () => {
  test('at desktop width the reading drawer and the summary share the right column without overlap', () => {
    const restore = fakeMatchMedia(false);
    try {
      setup();

      const right = summary().parentElement!;
      expect(right).toBe(details().parentElement);
      // Slice 12: the drawer has its own place above the summary, never on top of it.
      expect(right.firstElementChild).toBe(details());
      expect(right.lastElementChild).toBe(summary());
    } finally {
      restore();
    }
  });
});
