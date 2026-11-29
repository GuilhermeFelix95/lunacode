# Foundations

Approved 2026-11-28. Components ask for color **roles**, never raw values. Theme plugins replace these same roles and nothing else. When this file and `app/src/renderer/src/styles/tokens.css` disagree, the code wins until the maintainer decides (see `DESIGN.md`).

## Colour roles

| Role                              | Dark (default)                    | Light                             |
| --------------------------------- | --------------------------------- | --------------------------------- |
| `bg`                              | `#0d0e11`                         | `#f7f7f9`                         |
| `surface`                         | `#121317`                         | `#ffffff`                         |
| `fill-1`                          | `#181a1f`                         | `#f0f1f4`                         |
| `fill-2`                          | `#20232a`                         | `#e7e8ec`                         |
| `border`                          | `#ffffff1a`                       | `#0d0e1a1f`                       |
| `border-hover`                    | `#ffffff38`                       | `#0d0e1a47`                       |
| `divider`                         | `#ffffff0f`                       | `#0d0e1a14`                       |
| `text`                            | `#e7e8ec`                         | `#15161a`                         |
| `text-muted`                      | `#a4a6b0`                         | `#5b5d68`                         |
| `text-placeholder`                | `#84868f`                         | `#72747f`                         |
| `text-disabled`                   | `#5a5c65`                         | `#a9abb4`                         |
| `tint-hover-soft`                 | `#ffffff0a`                       | `#0d0e1a0a`                       |
| `tint-hover`                      | `#ffffff12`                       | `#0d0e1a12`                       |
| `tint-selected`                   | `#ffffff1a`                       | `#0d0e1a1a`                       |
| `tint-pressed`                    | `#ffffff24`                       | `#0d0e1a24`                       |
| `primary` / `-hover` / `-pressed` | `#e7e8ec` / `#ffffff` / `#c9cad1` | `#15161a` / `#2a2c33` / `#3c3e47` |
| `on-primary`                      | `#0d0e11`                         | `#ffffff`                         |
| `accent` / `accent-bg`            | `#86a0ff` / `#86a0ff1f`           | `#3d58d6` / `#3d58d61a`           |
| `focus`                           | `#86a0ff`                         | `#3d58d6`                         |
| `overlay`                         | `#000000a6`                       | `#0d0e1a66`                       |
| `shadow` / `shadow-strong`        | `#00000066` / `#000000a6`         | `#0d0e1a1f` / `#0d0e1a40`         |
| `success` / `-bg`                 | `#5fc08f` / `#5fc08f1f`           | `#1f8a56` / `#1f8a561a`           |
| `warn` / `-bg`                    | `#e0a84a` / `#e0a84a1f`           | `#a8680a` / `#a8680a1a`           |
| `danger` / `-bg`                  | `#ef6b66` / `#ef6b661f`           | `#c93b36` / `#c93b361a`           |

Neutrals carry about 95% of the interface. The accent marks only live things (focus, working, links). The primary action is the text colour itself, so no loud button competes with the agent's output.

## Type

Geist for interface and prose, Geist Mono for code, commands and paths. Both are SIL OFL and are bundled with the app, so the fonts do not need network requests. Fallbacks: Segoe UI, Cascadia Mono.

| Step    | Size / line  | Weight |
| ------- | ------------ | ------ |
| display | 28 / 36      | 500    |
| heading | 20 / 28      | 500    |
| title   | 16 / 24      | 500    |
| body    | 14 / 21      | 400    |
| small   | 13 / 18      | 400    |
| caption | 12 / 16      | 400    |
| code    | 13 / 20 mono | 400    |

## Spacing, radius, shadow, motion

- Spacing: 4px base. Steps 4, 8, 12, 16, 24, 32, 48.
- Radius: `sm` 4 (tags, kbd), `md` 6 (buttons, rows), `lg` 10 (cards, popovers), `full` (dots).
- Shadow: only on floating things. `shadow` for menus and tooltips, `shadow-strong` for dialogs and the command palette.
- Motion: `quick` 120ms (hover, press, tint), `fast` 200ms (closing menus), `medium` 300ms (opening panels and dialogs). Easing `cubic-bezier(0.2, 0, 0, 1)`. All motion is off under `prefers-reduced-motion`.

## Layout

| Piece                         | Size                                      |
| ----------------------------- | ----------------------------------------- |
| Window minimum                | 960 × 600                                 |
| Title bar                     | 36px (drag area and window controls only) |
| Sidebar                       | 264px, resizable 220 to 360, collapsible  |
| Conversation column           | max 720px, centred                        |
| Side panel (diff, files, git) | 360px, 280 to 60%                         |
| Status bar                    | 24px, plugin items on the right           |

## Interaction rules

| State    | Bordered pieces (inputs, secondary buttons, cards)                  | Borderless pieces (rows, ghost buttons, tabs) | Primary action    |
| -------- | ------------------------------------------------------------------- | --------------------------------------------- | ----------------- |
| Hover    | border becomes `border-hover`, background unchanged                 | `tint-hover-soft`                             | `primary-hover`   |
| Pressed  | `fill-2` plus `border-hover`                                        | `tint-pressed`                                | `primary-pressed` |
| Selected | `tint-selected`, border unchanged                                   | `tint-selected`, weight never changes         | n/a               |
| Focus    | 2px `focus` ring, 2px offset, keyboard only (`:focus-visible`)      | same                                          | same              |
| Disabled | `text-disabled` on the resting fill, no hover, `not-allowed` cursor | same                                          | same              |
| Loading  | same size as resting, label stays, 12px spinner                     | same                                          | same              |

Rules: at most one primary action per screen; hover is always subtler than selected; list rows keep a 2px gap; placeholders are lighter than muted text.

## Session state

| State     | Role         | Shown as                                                                   |
| --------- | ------------ | -------------------------------------------------------------------------- |
| Working   | `accent`     | dot with a slow pulse (static under reduced motion) and the word "Working" |
| Needs you | `warn`       | dot and the word "Needs you"; the count also appears on the project group  |
| Idle      | `text-muted` | dot only                                                                   |
| Failed    | `danger`     | dot and the word "Failed"                                                  |
| Done      | `success`    | dot, shown briefly after a turn completes                                  |

State is never shown by colour alone.

## How we write

Short, plain, no marketing words, no emoji. Buttons use verbs ("Allow", "Deny"). Errors say what happened and what to do next. All text goes through i18n (pt-BR and en).
