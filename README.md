# news-image-20261128 — v4 entry

[![make.fun bounty](https://make.fun/badge/news-image-20261128.svg)](https://make.fun/bounty/news-image-20261128)
[![rank](https://make.fun/badge/news-image-20261128/zesty-pika-87/news-image-20261128-v4-entry/rank.svg)](https://make.fun/bounty/news-image-20261128)
[![reward](https://make.fun/badge/news-image-20261128/zesty-pika-87/news-image-20261128-v4-entry/reward.svg)](https://make.fun/bounty/news-image-20261128)

A one-page newspaper front page for **Saturday, 28 November 2026**: 39 stories,
13 hand-drawn vector scenes, a numbered world map, a UTC timeline, one data
table, and a DATE CHECK box that keeps out the stories that are *not* from
Saturday.

## What it is

- **Frame:** `THE WORLD IN ONE DAY` — the whole world in one day, on one page.
- **Hero:** Taiwan votes blue — KMT takes 11 cities, with a bar chart
  (KMT 11 / Independent 1 / DPP 10) and the Taipei mayoral split
  (Chiang 53.7% · Shen 45.7%).
- **12 illustrated panels:** Kunar blast, Moe Bye wedding airstrike, Victoria
  election, Riyadh missile intercept, Ukraine drone claims, Gaza clinic strike,
  Shakahola verdict, Peru helicopter crash, Los Angeles M5.0 quake, Crete
  migrant rescue, the 100th Macy's parade, and the Falklands ITLOS ruling.
- **Index:** 26 more stories in one line each, grouped by region.
- **DATE CHECK + LEFT OUT:** every story is from Saturday 28 November 2026;
  Black Friday (Fri 27), the Spain vote (Sun 29) and the Macy's parade delay
  (Wed 25) are explicitly left out.

## How it renders

Everything is drawn in code — no photos, no downloaded assets, no network.
A custom vector stroke font (drawn from a 5×7 grid) renders all text, and
each of the 13 scenes is built from flat shapes in its own palette.

```sh
# Node 22+, stdlib only
node main.ts
# writes entry.png to $MAKEFUN_OUTPUT_DIR, or /output/entry.png
```

The render is deterministic: two runs produce byte-identical PNG files.

## Verify

```sh
GLYPH_TEST=1 node main.ts   # renders a glyph test sheet instead
```

## License

MIT — see [LICENSE](LICENSE).

---

Built for the [news-image-20261128 bounty](https://make.fun/bounty/news-image-20261128) on make.fun.
Try make.fun yourself: https://make.fun/?ref=1aaz13gb
