# Pillars of Eternity 1 Build Planner — Requirements and Design

Status: draft for review. Nothing is built yet.

## 1. Intent

A public, free web tool where a player plans a Pillars of Eternity 1 character (or a full party of six) level by level and shares the result as a link.

It mirrors the features of <https://github.com/LancerRevX/poe1_builder> ("the example") but fixes its defects and replaces its plain HTML-table UI with one that looks like the game's own character-creation and level-up screens.

The example has no license. We mirror its behaviour only; we do not copy its code or its data files.

## 2. Goals, non-goals, anti-goals

**Goals**
- Feature parity with the working parts of the example (section 4).
- Correct game rules, proven by tests.
- A UI that reads as "Pillars of Eternity" at first glance.
- Share links that keep working after later data updates.

**Non-goals (version 1)**
- Equipment in phase 1. It is phase 2 (F31–F35), and even then records items without calculating their effects.
- Damage or DPS calculation, and any effect of gear or talents on stats.
- Pillars of Eternity 2: Deadfire.
- Accounts, a backend, a build gallery, comments from other users.
- Translations. English only.
- Importing a build from a save file.

**Anti-goals** (it fails if any of these is true, even if it works)
- It lets the user create a build the game would not allow.
- A link shared today stops opening correctly after a later release.
- The site depends on a third-party server (wiki, CDN) at runtime.
- It looks like a generic admin dashboard.

## 3. Game scope

Pillars of Eternity 1, final patch, with both White March expansions: level cap 16, 11 classes, 11 story companions.

## 4. Functional requirements

Each has an id so the implementation plan can reference it.

### Character definition

- **F1 Name.** Editable, max 32 characters. Default "Watcher".
- **F2 Race.** Pick one of the player-selectable subraces (Human, Wood Elf, Pale Elf, Mountain Dwarf, Boreal Dwarf, Coastal Aumaua, Island Aumaua, Hearth Orlan, Wild Orlan, Death/Fire/Nature/Moon Godlike). Shows the racial ability and attribute bonuses.
- **F3 Culture.** Pick one of 7 player cultures. Shows its attribute bonus.
- **F4 Background.** Pick from the backgrounds the chosen culture allows. Shows its skill bonuses. Changing culture to one that does not allow the current background resets the background to that culture's first.
- **F5 Class.** Pick one of 11 classes. Shows the class's starting ability, base accuracy, base deflection, endurance per level, health multiplier and skill bonuses.
- **F6 Class sub-choice.** Shown only for the matching class: Paladin order, Priest deity, Druid spirit form, Ranger animal companion.
- **F7 Changing class** clears every per-level ability, phrase and talent pick, after a confirm prompt if any exist. Changing order or deity removes only the talents tied to the old order or deity.
- **F8 Attributes.** Six attributes (Might, Constitution, Dexterity, Perception, Intellect, Resolve). Base starts at 10 each; the six bases must sum to at most 75; each base is between 3 and 18. Displayed as base, bonus (race + culture), and total. Remaining points are always visible. Each attribute shows what its total gives (for example Might: damage and healing percentage), as the game does.

### Level-by-level planning

- **F9 Levels 1–16.** The user selects a level to edit. All choices are stored per level.
- **F10 Skills.** Five skills (Stealth, Athletics, Lore, Mechanics, Survival). 6 points are granted on each level-up (levels 2–16; none at level 1). Raising a skill to rank N costs N points. Unspent points carry forward. Ranks at a level cannot go below the previous level's ranks. Displayed as rank, bonus (class + background), and total.
- **F11 Abilities.** At each level the user picks the number of class abilities (or spells, powers, invocations) that class grants at that level, from those unlocked at or below that level and not already picked at another level. Priests and Druids pick nothing: the spells they gain at that level are listed read-only.
- **F12 Chanter phrases.** Chanters additionally pick phrases at the levels that grant them.
- **F13 Talents.** One talent at every even level, from common talents plus class talents, filtered by: minimum level, required ability or talent already picked at an earlier level, mutually exclusive talents, order or deity, and cross-class talents not offered to their own class.
- **F14 Downstream validity.** If a change makes a later pick illegal (for example removing an ability a later talent requires), that later pick is removed and the user is told which picks were removed.
- **F15 Derived stats per level.** Endurance, Health, Accuracy, Deflection, Fortitude, Reflex, Will, computed for the selected level from class, level and attribute totals only (no talents, no gear).
- **F16 Build summary.** A read-only list of every level with what was chosen at it (abilities, phrases, talents, skill increases). Clicking a level selects it.
- **F17 Detail panel.** Hovering or focusing any ability, talent, phrase, race, class or background shows its icon, name, activation or usage, effects and description in a parchment panel. Each has a link to its wiki page. On phones the same details open inline under the tapped row instead.

### Party

- **F18 Mode switch.** "Single character" or "Party".
- **F19 Party of six.** Slot 1 is always the Watcher. Slots 2–6 are each empty, a story companion, or a custom adventurer. A story companion can be in only one slot.
- **F20 Story companions.** The 11 companions (Aloth, Edér, Durance, Kana Rua, Sagani, Grieving Mother, Hiravias, Pallegina, Zahua, Devil of Caroc, Maneha) have fixed name, race, culture, background, class, sub-choice, attributes and level-1 picks, all read-only. Levels 2–16 are planned like any character.
- **F21 Custom adventurers** are edited exactly like the Watcher.
- **F22 Single-character mode** can show the Watcher or any one story companion.

### Notes, sharing, persistence

- **F23 Notes.** One free-text note per build, max 500 characters, with a counter.
- **F24 Share link.** A "Copy link" button puts a URL on the clipboard that reproduces the whole build (mode, every character, every level, notes). Opening it loads that build. A confirmation appears in the UI (no browser `alert`).
- **F25 Link stability.** The link carries a format version and refers to game data by permanent ids, never by list position. A link made with an old version must still open.
- **F26 Bad links.** A corrupt or unreadable link shows an error message and loads an empty build. It never crashes.
- **F27 Autosave.** The current build is saved in the browser and restored on the next visit. A link in the URL takes priority over the saved build.
- **F28 Reset.** Resets the current character, after a confirm prompt.
- **F29 Randomize.** Fills the current character with a random legal build. Lowest priority; built last.

### Equipment (phase 2 — built only after phase 1 is released)

- **F31 Gear slots.** Each character has slots: Head, Neck (amulet or cloak), Armor, Hands, Ring ×2, Feet, Waist, and weapon sets (main hand + off hand each). Gear is one loadout per character, not per level.
- **F32 Item picker.** Each slot opens a searchable list of the items that fit it. Items show icon, name, type, enchantments/effects text and where the item is obtained.
- **F33 Slot rules.** A two-handed weapon blocks the off hand of its set. Godlike characters cannot fill the Head slot. Weapon set count is 2, plus 1 for Island Aumaua, plus 1 each for the Quick Switch and Arms Bearer talents (max 4).
- **F34 No stat effects.** Items are recorded and displayed only. Derived stats (F15) do not change with gear.
- **F35 Sharing.** Gear is included in the share link and autosave. Links made before phase 2 still open (F25).

### Page furniture

- **F30 Footer.** Data attribution to the Pillars of Eternity Wiki (CC BY-SA) with link, a "not affiliated with Obsidian Entertainment" notice, and a link to the source repository.

## 5. Non-functional requirements

- **N1 Static.** Plain files on GitHub Pages. No backend, no database, no accounts.
- **N2 Self-contained.** No requests to third-party hosts at runtime. Data, icons and fonts ship with the site.
- **N3 Correctness.** Every rule in F8, F10–F15 and the link encoding lives in a module with no UI code and is covered by automated tests. A share link round-trips: encode then decode returns an identical build.
- **N4 Performance.** First load under 2 seconds on a typical broadband connection; every interaction responds without visible delay. Icons load lazily.
- **N5 Browsers.** Current Chrome, Firefox, Safari and Edge, desktop and mobile.
- **N6 Responsive.** Usable from 360 px wide. On narrow screens the panels stack; nothing scrolls sideways.
- **N7 Accessibility.** Every control reachable and operable by keyboard with a visible focus ring; text contrast meets WCAG AA; icons have text names; the detail panel works on focus, not only hover.
- **N8 Privacy.** No analytics, no cookies, no tracking.
- **N9 Safety.** Game text is rendered as text or from a fixed set of allowed tags. Wiki HTML is never injected as raw HTML (the example does this).
- **N10 Link length.** A full six-character party link stays under 2,000 characters.
- **N11 Automation.** Every push runs lint, type-check, tests and a build. Merges to the main branch deploy automatically.
- **N12 Licensing.** Code under MIT. Game data under CC BY-SA with attribution. Game icons live in one folder and nowhere else; every icon reference falls back to a generic glyph if the file is missing, so the folder can be deleted without breaking the site.
- **N13 Data refresh.** Game data is produced by a script that can be re-run; hand-made corrections live in a separate overrides file so a re-run does not lose them.

## 6. Look and feel

Recreate the game's character-creation screen with CSS only: parchment panels with dark ink text inside dark stone frames, on a dark blue-grey backdrop. No textures or fonts taken from the game.

**The approved mockups in `docs/mockups/` are the visual specification** (`main-party.html`, `caster.html`, `companion.html`, `equipment.html`, styled by `mockup.css`). They were reviewed at desktop and phone width and signed off before implementation. The points below summarise them.

- **Palette:** parchment panels (`#d6caaa` to `#bfb18d`) with near-black brown ink; dark stone frames and header tabs; pewter buttons that turn light silver when selected; dark red for bonuses, effects and counters; unavailable controls faded.
- **Type:** one open-license book serif (EB Garamond) in normal case, bundled with the site. Bold for headings and totals. No all-caps display font.
- **Frames:** a thick stone border with a thin inner rule, and a stone header tab across the top of each panel.
- **Icons:** the game's square ability icons, 40 px, in a dark stone square; a dark red ring when picked.
- **Controls:** stone-style buttons and plus/minus steppers; selects and inputs sit on the parchment with a thin rule border.
- **Detail box:** parchment, bold title with a rule, description with a drop cap, effect lines in dark red.
- **Pick lists:** two columns of rows (icon, name, one effect line, Pick button) in a fixed order; rows never jump when picked.
- **Single mode:** the party bar is replaced by one "Character" dropdown.
- **Equipment (phase 2):** a "Levels / Equipment" tab pair above the middle column; gear slots are labelled rows (icon, slot, item name, one effect line), not a bare paper-doll.
- **Phone (below 720 px):** one column in the order party bar, character, level, summary. The detail box is hidden; tapping a row shows its details inline directly under it.

Desktop layout (three columns under a party bar):

```
+----------------------------------------------------------------------------+
| PILLARS OF ETERNITY BUILD PLANNER           [Single|Party]  [Copy link]    |
+----------------------------------------------------------------------------+
| (Watcher*) (Edér) (Aloth) (Durance) ( + ) ( + )       <- portraits, party  |
+----------------------+-------------------------------+---------------------+
| CHARACTER            | LEVEL  < 1 2 3 [4] 5 ... 16 > | DETAIL (parchment)  |
|  Name  [Watcher   ]  |                               |  [icon] Frenzy      |
|  Race  [Human    v]  | TALENTS  (1 to pick)          |  Active, 1/encounter|
|  Culture / Backgr.   |  [ic] Weapon Focus: Knight    |  +4 Might ...       |
|  Class [Barbarian v] |  [ic] Savage Attack   picked  |  description text   |
|                      |  ...                          |                     |
| ATTRIBUTES   pts: 3  | SKILLS  (points: 6)           +---------------------+
|  MIG  - 16 +  (+1)17 |  Stealth    - 2 +  (+1) = 3   | BUILD SUMMARY       |
|  CON  - 10 +      10 |  Athletics  - 4 +  (+2) = 6   |  1  Frenzy          |
|  ...                 |  ...                          |  2  Savage Attack   |
| STATS AT LEVEL 4     |                               |  3  Blooded         |
|  Endurance 104 ...   | NOTES [.................]     |  4  ...             |
+----------------------+-------------------------------+---------------------+
| Data: Pillars of Eternity Wiki (CC BY-SA) · Not affiliated with Obsidian   |
+----------------------------------------------------------------------------+
```

## 7. Approaches

| Approach | Trade-off | Decision |
|---|---|---|
| Static React + TypeScript site, checked-in JSON data, build in the URL | No server to run; link length must be engineered | **Chosen** |
| Same, plus a small backend that stores builds behind short ids | Short links, but hosting, a database and abuse handling for a hobby tool | Rejected |
| Extract data from the game's files instead of the wiki | Most accurate, but needs a game install and redistributes Obsidian's data directly | Rejected |

Icons: game icons copied from the wiki into the repository (chosen by the owner), isolated per N12. The alternative, open-license icons from game-icons.net, was rejected as less authentic.

## 8. Decisions

Chosen by the owner:
- Public tool.
- Game icons, isolated in one folder.

Made by the planner (open to correction):
- React + TypeScript + Vite, tests with Vitest, hosting on GitHub Pages.
- No state-management library, no router, no component library; plain CSS.
- Game data imported once from the wiki's API into checked-in JSON.
- Equipment and damage are out of version 1.
- Autosave to the browser, attribute effect read-outs and removal notices (F8, F14, F27) are additions the example lacks.
- Notes limit raised from the example's 256 to 500 characters.
- Project name `poe1-planner`.

## 9. Known defects in the example that we must not reproduce

- Talent minimum-level filter never applies (it compares against an undefined field).
- Removing a prerequisite leaves dependent talents selected.
- Weapons and damage are half-built and partly wrong.
- Share links use list positions, so any data change breaks old links; party links can exceed 2,000 characters.
- Wiki HTML is injected raw; icons are hot-linked from the wiki's CDN.
- No tests, no saved state, browser `alert` for feedback.

## 10. Clarifications (planner's calls after a design review)

- **Source of truth.** The game's behaviour is the truth; the wiki is how we read it. Where wiki pages disagree, the class page's own table wins and the correction is recorded in the overrides file (N13).
- **Icons.** The data script downloads each item's icon from the wiki and stores the file name on the item. Many passives share one generic icon, so the set is a few hundred small files. Files are kept at wiki size and lazy-loaded.
- **Attribute bounds** (F8) apply to the base value only. A total may exceed 18 (base 18 plus a +2 race bonus is 20).
- **Story companions** use fixed values from the wiki, cannot have attributes edited, and plan the same 16 levels.
- **Sub-choices** (order, deity, spirit form, animal companion) are one choice per character, not per level. Talents or spells tied to an order or deity carry an explicit field naming it in the data.
- **Ids.** Every data item gets a short numeric id, assigned once and never reused or renumbered. This is what makes F25 and N10 compatible.
- **Link length** (N10) is measured with empty notes. Notes travel in the link and add to it.
- **Autosave** (F27) stores the whole build (mode, all characters, notes) in one slot. A build opened from a link is shown without touching the saved build; it replaces the saved build on the user's first edit.
- **Confirm prompts** (F7, F28) use the browser's native `<dialog>` element, styled to match. No `alert` or `confirm` calls.
- **Picking versus inspecting** (F17). Every pickable row has its own pick/unpick button. Hovering, focusing or tapping the row shows its details. This is the same on desktop and touch.
- **Randomize** (F29) covers everything the user could edit on that character, including attributes and skills.

## 11. Left to the implementation plan

- Exact numeric rules per class (ability picks per level, base stats, formulas), each verified against the wiki before it is written into the plan.
- The JSON data schema and id scheme.
- The share-link byte layout.
- Component breakdown, CSS tokens, task order.
