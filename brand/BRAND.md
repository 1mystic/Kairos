# Kairos · brand

**name:** Kairos (καιρός), "the right moment". the app's job is picking the right question at the right time before your exam. (working name, check trademark + domain before launch; alt: Metis, Praxis.)
**tagline:** the right question, at the right time.
**voice:** calm senior who's done it. direct, warm, no hype, no guilt. "you're 2 days behind, here are two ways to fix it." never "you failed!". hindi-english code-mix ok in tips.

## colour
a quiet reading room: warm grey paper, one library green, ochre for attention. every pair below has a dark counterpart in `tokens.css`.
| token | hex | use |
|---|---|---|
| ink / slate | #30352F / #5C6159 | text / secondary text |
| paper | #F8F7F3 | page |
| surface-2 / surface | #FDFDFA / #FFFFFF | cards / fields and overlays |
| soft / surface-3 | #EFEEE8 / #E6E8E0 | wells, table heads, hover / tracks, chips, pressed |
| line / line-2 | #DCDDD5 / #B9BCB1 | hairlines / control edges |
| primary (library green) | #4B6351 | buttons, links, active, **on track** |
| primary-50 / sage | #DFE8DE / #E4E9DF | selected rows / the one filled hero panel on a page |
| accent (ochre) | #B17A24 | countdown, streaks, **slightly behind** |
| accent-ink | #7A5212 | ochre for TEXT on light backgrounds (contrast at least 4.5:1) |

**status colours, for meaning only:**
| token | use |
|---|---|
| good `--good` / `--good-50` / `--good-ink` / `--on-good` | correct, success, saved, on track, improved |
| warn = accent | needs attention, slightly behind, expiring |
| bad `--bad` / `--bad-50` / `--bad-ink` / `--on-bad` | wrong, error, behind, failed, destructive actions |

always pair a status colour with an icon or words. text on tints uses the `-ink` variants. classes live in `app/src/styles/semantic.css`.

**CBT exam screen is the only exception**, `--cbt-*` tokens mimic NTA exactly (realism > brand).

## type
- page titles, section titles and question text: **Gelasio** (serif, weight 400 to 500). UI and body: **Inter**. code: **JetBrains Mono**. hindi: **Noto Sans Devanagari**. `tabular-nums` for timers and scores. all self-hosted.
- math: KaTeX (+ **mhchem** for `\ce{}` / `\pu{}` chemistry).

## question media
- images: webp only, content-addressed `/img/{id}.w{480|960}.webp`, inline in markdown as `![alt](img:<id>)`, metadata `{id,w,h,alt,variants}` in the question → client renders `<img srcset sizes width height loading=lazy decoding=async>` (no layout shift), service worker cache-first. ≤80KB per variant. alt text required.
- dark mode: images keep a white backing card (diagrams are drawn on white); never invert.

## logo
`logo.svg`, a K whose diagonal is an hourglass waist; the ochre dot = the moment. mark alone = `logo-mark.svg` (app icon, favicon). min size 20px. clear space = height of the dot.

## ui feel
**quiet and exact.** cards are paper-white with a 1px hairline. radius 10 cards / 8 buttons and inputs / 6 tags. shadows only on hover lift and on overlays, no gradients. at most one filled sage panel per page. one spacing scale (4/8/12/16/24/32/48/64), tap targets at least 44px, dark mode first-class (students study at night). focus = 2px primary ring. full rules: `docs/10_DESIGN_SYSTEM.md`.

## writing
- **no em dashes** anywhere a student reads: use a comma, a colon or a new sentence.
- **no eyebrow labels**: nothing small sits above a heading to introduce it. the heading says it, or a line below does.
