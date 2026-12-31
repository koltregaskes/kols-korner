# Accessibility evidence — 31 December 2026

Re-verification of the accessibility claims in `ACCESSIBILITY.md` on the
rebased PR #70 head (`pr-70`, commit `6ae4c51`), against today's `main`
(`41cf351`). Supersedes the route counts in the 17 November receipt: the site
now has 370 HTML routes (was 372).

Environment: macOS (Darwin 27.2.0), Node v24.22.3, Playwright 1.65.0,
Microsoft Edge channel (`msedge`), all external requests intercepted/aborted —
no real fonts, no live host, no screen reader.

## Commands and results

| Check | Command | Result |
| --- | --- | --- |
| axe sweep, all routes | `npx playwright test tests/launch.spec.mjs` | 1110 passed / 0 failed (370 routes × 320/390/1280px, ~9.3 min) |
| Keyboard traversal | `npx playwright test tests/accessibility-controls.spec.mjs` | 24 passed / 0 failed (8 routes × 3 widths) |
| Other browser specs | `npx playwright test tests/news-state.spec.mjs tests/overflow.spec.mjs tests/csp.spec.mjs tests/privacy.spec.mjs` | 34 passed / 0 failed |
| Node tests | `node --test 'tests/*.test.mjs'` | 145 passed / 0 failed (requires `python` on PATH; a `python3` shim was used) |
| Touch-target measurement | `node measure-targets.mjs` (untracked helper, same interception) | footer targets 342×24px min-height at 390px; inline links 17–21px under the 2.5.8 inline exception; no target reaches 44×44px |

## Scope boundary

- The **axe sweep** (`launch.spec.mjs`) covers every HTML route at all three
  widths and enforces WCAG 2.0/2.1/2.2 A/AA with zero tolerated violations,
  including `target-size`.
- The **keyboard traversal spec** (`accessibility-controls.spec.mjs`) covers
  only 8 routes (`/`, `/posts/`, `/news/`, `/links/`, `/about/`, `/404.html`,
  `/privacy.html`, one post) × 3 widths = 24 cases. It does not cover every
  route.
- The **Node suite** result depends on `python` resolving; without it, 16
  `security-pages.test.mjs` "meta admission" cases fail identically on plain
  `main` — environmental, not a regression.

## Pending (not covered by this receipt)

Screen-reader speech/output, real-device touch use, 200% zoom, live-host
conditions, fresh Lighthouse scores.

## File hashes at measurement time (SHA-256)

- `tests/launch.spec.mjs` — `bc7466f94a5151cc3335e129935e0f6416f70a6d1ba17a85c022a29dd912c065`
- `tests/accessibility-controls.spec.mjs` — `9ef0c3ed34a945396c36172789be24458cbbf4e8dfd7f05b3f776418131f2460`
- `site/styles.css` — `c073db7330811c25906d4d063132bea31a9e7829f16297ac246ec0ee32639914`
- `site/news/index.html` — `c5eaa527d5507616e6b3400ad7b93e8e4aafc4dfbc710f56b0fbc8b2829e1d32`
- `playwright.config.mjs` — `23a3c7d83966325b02f19b6c3f1c62853ecdfeafe2abfd9bc1ae0d401500a811`
