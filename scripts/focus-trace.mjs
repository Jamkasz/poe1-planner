// Real-browser proof for dialog focus: run it in a Chromium page's own console on the built app,
// or paste the body of run() wherever you can evaluate in the page. It clicks through every dialog
// path and records document.activeElement straight after each click and at 16, 100 and 1000 ms.
//
// Run: npm run build, npm run preview, open the preview, then paste this file's run() call in the
// page console. jsdom cannot prove these paths: the browser, not the test, is what loses focus.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function who() {
  const active = document.activeElement;
  if (!active) return 'none';
  const marker = active.getAttribute('data-focus');
  const label = active.getAttribute('aria-label') || (active.textContent || '').trim().slice(0, 12);
  return `${active.tagName}${marker ? `[${marker}]` : ''} "${label}"`;
}

async function readings(label) {
  const seen = [who()];
  await sleep(16);
  seen.push(who());
  await sleep(84);
  seen.push(who());
  await sleep(900);
  seen.push(who());
  return `${label}: sync=${seen[0]} | 16ms=${seen[1]} | 100ms=${seen[2]} | 1000ms=${seen[3]}`;
}

/** Clicks through the five dialog paths and returns one line of readings for each. */
export async function run() {
  const sleepFor = sleep;
  const button = (name) => [...document.querySelectorAll('header .actions button')]
    .find((item) => item.textContent.trim() === name);
  const dialog = () => [...document.querySelectorAll('dialog')].find((item) => item.hasAttribute('open'));
  const dialogButton = (name) => {
    const open = dialog();
    return open ? [...open.querySelectorAll('button')].find((b) => b.textContent.trim() === name) : null;
  };
  const results = [];

  // A character with a choice: Wizard, answering the class-change question it raises.
  const classRow = document.getElementById('character-class');
  if (classRow) {
    classRow.click();
    await sleepFor(300);
    const wizard = [...document.querySelectorAll('[role="option"]')].find((o) => /Wizard/.test(o.textContent || ''));
    if (wizard) wizard.click();
    await sleepFor(400);
    const change = dialogButton('Change class');
    if (change) change.click();
    await sleepFor(500);
  }

  const paths = [
    ['1 Randomize confirm', 'Randomize', 'Randomize'],
    ['2 Reset character confirm', 'Reset character', 'Reset'],
  ];
  for (const [label, opener, answer] of paths) {
    button(opener).click();
    await sleepFor(350);
    const target = dialogButton(answer);
    if (!target) { results.push(`${label}: dialog did not open`); continue; }
    target.focus();
    target.click();
    results.push(await readings(label));
  }

  // Party paths: Edér in slot 2 so Reset party is offered.
  button('Party').click();
  await sleepFor(300);
  const slot = document.querySelector('select[aria-label="Slot 2 character"]');
  if (slot) {
    const setValue = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
    setValue.call(slot, 'c2');
    slot.dispatchEvent(new Event('change', { bubbles: true }));
    await sleepFor(300);
  }
  button('Reset party').click();
  await sleepFor(350);
  const confirmParty = dialogButton('Reset party');
  if (confirmParty) {
    confirmParty.focus();
    confirmParty.click();
    results.push(await readings('3 Reset party confirm'));
  } else {
    results.push('3 Reset party confirm: dialog did not open');
  }

  for (const [label, last] of [['4a Randomize Cancel', 'Cancel'], ['4b Randomize Escape', 'Escape']]) {
    await sleepFor(300);
    button('Randomize').click();
    await sleepFor(350);
    const open = dialog();
    if (!open) { results.push(`${label}: dialog did not open`); continue; }
    if (last === 'Cancel') dialogButton('Cancel').click();
    else open.dispatchEvent(new Event('cancel', { cancelable: true }));
    results.push(await readings(label));
  }

  for (const [label, last] of [['5a Reset party Cancel', 'Cancel'], ['5b Reset party Escape', 'Escape']]) {
    button('Party').click();
    await sleepFor(300);
    button('Reset party').click();
    await sleepFor(350);
    const open = dialog();
    if (!open) { results.push(`${label}: dialog did not open`); continue; }
    if (last === 'Cancel') dialogButton('Cancel').click();
    else open.dispatchEvent(new Event('cancel', { cancelable: true }));
    results.push(await readings(label));
  }

  return results;
}
