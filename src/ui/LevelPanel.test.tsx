// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import App from './App';

function setup() {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

function levelsPanel() {
  return screen.getByRole('region', { name: 'Levels' });
}

describe('LevelPanel', () => {
  test("level 1 shows 'Skill points are gained from level 2.'", () => {
    setup();

    expect(screen.getByText('Skill points are gained from level 2.')).toBeInTheDocument();
  });

  test("at level 2 raising Athletics three times leaves 'points: 0' and disables every increase button", async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: '2' }));

    for (let i = 0; i < 3; i += 1) {
      await user.click(screen.getByRole('button', { name: 'Increase Athletics' }));
    }

    expect(screen.getByText('points: 0')).toBeInTheDocument();
    const panel = within(levelsPanel());
    for (const button of panel.getAllByRole('button', { name: /^Increase / })) {
      expect(button).toBeDisabled();
    }
  });

  test("selecting level 4 changes a new Barbarian's endurance from 48 to 96", async () => {
    const user = setup();

    expect(
      within(screen.getByRole('region', { name: 'Stats at level 1' })).getByText('48'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '4' }));

    expect(
      within(screen.getByRole('region', { name: 'Stats at level 4' })).getByText('96'),
    ).toBeInTheDocument();
  });

  test('the next arrow moves from level 1 to level 2 and is disabled at 16', async () => {
    const user = setup();
    const next = screen.getByRole('button', { name: 'Next level' });
    expect(screen.getByRole('button', { name: 'Previous level' })).toBeDisabled();

    await user.click(next);
    expect(within(levelsPanel()).getByRole('heading', { name: 'Level 2' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '16' }));
    expect(next).toBeDisabled();
  });
});
