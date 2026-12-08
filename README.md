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
```

## Licences

- **Code:** MIT — see [LICENSE](LICENSE).
- **Game data:** taken from the [Pillars of Eternity Wiki](https://pillarsofeternity.fandom.com)
  and licensed under [CC BY-SA](https://creativecommons.org/licenses/by-sa/3.0/).
  Attribution goes to the wiki and its contributors.
- **Game icons:** intended to be used for identification only and served from
  `public/icons/` (to be added in a later slice). No icons other than those
  needed to identify game content are intended to be redistributed.
- **Font:** EB Garamond is bundled via [`@fontsource/eb-garamond`](https://fontsource.org/fonts/eb-garamond)
  and licensed under the [SIL Open Font License 1.1](https://openfontlicense.org).

Pillars of Eternity and all related content are trademarks and copyrights of
Obsidian Entertainment and Paradox Interactive. This is an unofficial fan
project and is not affiliated with or endorsed by either company.
