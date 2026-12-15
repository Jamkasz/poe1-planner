# Pillars of Eternity Build Planner

A static web planner for **Pillars of Eternity 1** characters and parties. You
plan a build level by level, watch each choice change the derived stats, and
share the finished build as a link. The interface is styled after the game's own
screens.

> **Status:** work in progress. This is the first slice — the character sheet —
> currently being built. Features described here as future work (icons, sharing,
> equipment) do not exist yet.

## Prerequisites

- [Node.js](https://nodejs.org/) **20.19 or newer** (required by Vite).

## Commands

```sh
npm install        # install dependencies
npm run dev        # start the local dev server
npm test           # run the test suite
```

Other useful scripts:

```sh
npm run lint       # lint with ESLint
npm run typecheck  # type-check with TypeScript
npm run build      # type-check and produce a production build in dist/
npm run import-data # refresh abilities, talents, icons and emblems from the wiki
```

## Refreshing the game data

Abilities and talents come from the wiki's Cargo tables, so they are refreshed
with a script instead of being typed by hand:

```sh
npm run import-data
```

- The script is plain Node with no extra packages. It waits between requests
  because the wiki rate-limits, and it treats a failed request or download as a
  warning it prints, never as a reason to invent data.
- It writes `src/data/abilities.json`, `src/data/talents.json` and
  `public/icons/`, then prints the ability, talent and icon counts, plus how many
  culture and background emblems are present. A file already on disk is never
  downloaded again or overwritten.
- **Ids are never renumbered.** `scripts/ability-id-registry.json` maps each wiki
  internal name (or name) to a permanent number. An entry that disappears stays
  in the registry, so a saved build never points at a different ability.
  `src/data/ability-ids.json` and `scripts/ability-id-registry.json` are
  generated: only `npm run import-data` writes them, never by hand.
- Hand corrections live in `scripts/overrides.json`: `abilities` and `talents`
  merge a partial record over the imported one (`subName`,
  `requiresAbilityNames`, `requiresTalentNames`, `excludesTalentNames` are
  resolved to ids by the script), and `removeAbilities` / `removeTalents` drop
  rows. Every override name is checked; an unknown name is reported.
- Adding `--dry-run` reads and maps everything but writes nothing; it prints the
  counts the tests check.

## Licences

- **Code:** MIT — see [LICENSE](LICENSE).
- **Game data:** taken from the [Pillars of Eternity Wiki](https://pillarsofeternity.fandom.com)
  and licensed under [CC BY-SA](https://creativecommons.org/licenses/by-sa/3.0/).
  Attribution goes to the wiki and its contributors.
- **Game icons and emblems:** game item icons used for identification only, served
  from `public/icons/`. See [`public/icons/NOTICE.txt`](public/icons/NOTICE.txt);
  the folder can be deleted and the site still works, with plain fallback glyphs
  for icons and a bare slot where an emblem has no art.
- **Site icon:** original artwork made for this fan project with an AI picture
  model, inspired by the game's adra crystal. The game's own icon is not used.
- **Font:** EB Garamond is bundled via [`@fontsource/eb-garamond`](https://fontsource.org/fonts/eb-garamond)
  and licensed under the [SIL Open Font License 1.1](https://openfontlicense.org).

Pillars of Eternity and all related content are trademarks and copyrights of
Obsidian Entertainment and Paradox Interactive. This is an unofficial fan
project and is not affiliated with or endorsed by either company.
