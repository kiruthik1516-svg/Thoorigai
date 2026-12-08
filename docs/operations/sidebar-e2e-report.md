# Sidebar end-to-end test report

Date: 2026-12-07 · Scope: the grouped, animated sidebar (PR #68, merged; follow-ups in the `fix/sidebar-e2e-findings` PR) · Tested against Vercel preview deployments, signed in as the QA admin, moderator and staff accounts.

## Summary

- 19 device/viewport profiles (13 in the rerun) and 4 browser engines (Chromium, Edge, Firefox, WebKit) were exercised, with roughly 50–95 checks per profile.
- The first run found **3 real product bugs**, all in the responsive layout. All 3 are fixed in `62160c2` and re-verified.
- After the fixes every profile passes except two WebKit transport errors on one phone profile (an HTTP/2 framing error and a lost frame id from the test driver, not the app) and one WebKit-only cancelled-fetch page error.
- The remaining findings (fold not remembered, a blocked zod eval probe) are fixed in the follow-up PR; the rest were preview-only or test-driver noise.
- New regression tests: `tests/sidebar-nav.test.ts`, `tests/components/Sidebar.test.tsx` (665 unit tests pass in total) and `tests/sidebar.spec.ts` (Playwright).

## What was tested

| Area          | Checks                                                                                                                                                                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Structure     | 6 entries (Dashboard, Students, Courses, Finance, Team, Settings); 18 pages each reachable exactly once; single-child entries are plain links; role filtering (admin / moderator / staff)      |
| Accordion     | one group open at a time, chevron `aria-expanded` / `aria-controls`, active group open on deep links, re-opens the active group on navigation                                                  |
| Motion        | sliding highlight glides between items, fold animation, label fade, reduced-motion preference respected                                                                                        |
| Fold / rail   | hamburger fold to the 68px rail, unfold, Ctrl/Cmd+B (ignored while typing in a field), 9 rapid presses end in a clean width, rail survives navigation, pressing a group on the rail expands it |
| Loading state | navigating with the sidebar expanded and folded: no layout shift, no stuck highlight                                                                                                           |
| Responsive    | permanent sidebar at 1024px and up; drawer below 1024px and on short landscape screens; resizing across the breakpoint with the drawer open                                                    |
| Accessibility | axe scan, accessible names on the rail (labels hidden), keyboard order and focus, 44px touch targets on coarse pointers, dark mode                                                             |
| Stability     | uncaught page errors and console errors while visiting eight pages                                                                                                                             |

## Devices and engines

| Profile                                     | Viewport                   | Engine                |
| ------------------------------------------- | -------------------------- | --------------------- |
| Desktop 1920 / 1440 / 1280 / 1024           | as named                   | Chrome                |
| Desktop 1440                                |                            | Firefox, WebKit, Edge |
| Breakpoint edge                             | 1023                       | Chrome                |
| iPhone SE / iPhone 14 / iPhone 14 landscape | Playwright device profiles | WebKit                |
| Pixel 7 / Galaxy S9                         | Playwright device profiles | Chromium              |
| Phone sideways                              | 814×380                    | Chromium              |
| iPad mini portrait / landscape              | Playwright device profiles | WebKit                |
| iPad Pro portrait / landscape               | Playwright device profiles | WebKit                |
| Galaxy Tab S4                               | Playwright device profile  | Chromium              |

## Results

First run is the code before the fix (PR #66 preview with the grouped sidebar). Second run is after `62160c2`.

| Profile                | Before (pass / fail) | After (pass / fail)                              |
| ---------------------- | -------------------- | ------------------------------------------------ |
| Desktop 1920 Chrome    | 53 / 1               | not rerun (same code path as 1440)               |
| Desktop 1440 Chrome    | 84 / 1               | 86 / 0                                           |
| Desktop 1280 Chrome    | 54 / 1               | not rerun                                        |
| Desktop 1024 Chrome    | 47 / 4               | 51 / 0                                           |
| Desktop 1440 Firefox   | 52 / 1               | not rerun                                        |
| Desktop 1440 WebKit    | 49 / 3               | not rerun                                        |
| Edge 1440              | 53 / 1               | not rerun                                        |
| Breakpoint 1023        | 16 / 11              | 51 / 0                                           |
| iPhone SE              | 93 / 0               | 91 / 2 (test driver / network errors, see below) |
| iPhone 14              | 51 / 0               | 51 / 0                                           |
| iPhone 14 landscape    | 51 / 0               | not rerun                                        |
| Pixel 7                | 94 / 0               | 93 / 0                                           |
| Galaxy S9              | 51 / 1               | 51 / 0                                           |
| iPad mini              | 4 / 15               | 51 / 0                                           |
| iPad mini landscape    | 2 / 36               | 81 / 1 (WebKit cancelled-fetch page error)       |
| iPad Pro landscape     | 2 / 21               | 51 / 0                                           |
| iPad Pro portrait      | n/a                  | 51 / 0                                           |
| Phone sideways 814×380 | n/a                  | 51 / 0                                           |
| Galaxy Tab S4          | 4 / 15               | 52 / 0                                           |

The large "before" failure counts on tablets and the 1023px profile all trace back to bug 1 below: the drawer opened empty, so every click inside it timed out. The 1920, 1280, Firefox, WebKit and Edge desktop profiles were not rerun because bug 2 and bug 3 are in code shared with the 1440 profile.

## Bugs found and fixed (`62160c2`)

1. **Empty drawer at 769–1023px and on short landscape phones wider than 768px.** The desktop sidebar is hidden below 1024px (or on screens at most 500px tall), but the rule that makes the sidebar inside the drawer visible only existed at 768px and under. Tablets and large landscape phones opened a blank drawer. The drawer rule now applies at every drawer width.
2. **Fold ignored at exactly 1024px.** A media query forced the sidebar to 220px, so it beat the folded 68px rule. The folded rule now has higher specificity than the width query.
3. **Drawer stuck open after growing past the breakpoint.** Resizing from a phone-sized window to desktop with the drawer open left the dimmed overlay over the desktop layout. The shell now closes the drawer when the drawer media query stops matching.

## Observations and what happened to them

| #   | Observation                                                                                                   | Outcome                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Folded state reset to expanded on reload                                                                      | **Fixed.** The fold is stored in a `sidebar-collapsed` cookie and read by the dashboard layout, so the first paint already has the right width (no expanded-then-folded flash). Covered by `tests/sidebar-preference.test.ts` and a Playwright reload test.                                                                                                                                                                 |
| 2   | Firefox / WebKit console error: "blocked a JavaScript eval (script-src)"                                      | **Fixed.** Traced on production (no preview toolbar) to zod's `new Function("")` capability probe in the client bundle (`3opfhra8vgzyb.js`). The probe is caught, so nothing broke, but the CSP blocks it and browsers log it. The browser now runs zod in `jitless` mode (`components/ZodClientConfig.tsx`); the server keeps the compiled validators.                                                                     |
| 3   | "Refused to apply a stylesheet…", "Applying inline style violates…", `vercel.live` frame refusals on previews | **Preview-only, no code change.** The `vercel.live/_next-live/feedback` refusals are the Vercel comment toolbar, which exists only on previews. Production, with the same eight pages, shows none of the stylesheet or inline-style messages in WebKit; the only WebKit console error there is the cancelled-fetch "Load failed" in observation 4. Neither the sidebar nor the `motion` package injects `<style>` elements. |
| 4   | WebKit-only page error "due to access control checks" on `_rsc` / `/api/notifications`                        | **Not an app bug.** WebKit reports a fetch that was cancelled by the next navigation as a page error. The notification fetch already catches its failures, and Playwright's own suite does not listen for page errors. Chromium and Firefox stay silent.                                                                                                                                                                    |
| 5   | iPhone SE "drawer" and "dark mode" failures on the rerun                                                      | **Test infrastructure.** `Protocol error (Playwright.navigate): Cannot find web frame` and `Error in the HTTP2 framing layer`, both raised by `page.goto` before the page loaded.                                                                                                                                                                                                                                           |

## Test infrastructure issues (not product bugs)

- Supabase rotates refresh tokens, so parallel runs sharing one signed-in session revoked each other. Each device now signs in on its own.
- WebKit sometimes reports "navigation interrupted by another navigation"; the harness retries those loads.
- Preview URLs are SSO protected, so runs use a time-limited share link.

## Limitations

- Devices are Playwright emulations (viewport, user agent, touch), not real hardware. Real-device touch scrolling, momentum and the iOS Safari address bar are not covered.
- Desktop Firefox and WebKit were run once, before the fixes.
- Everything ran against Vercel previews, not production.
- Observation 3 was cleared by a production check in WebKit and Firefox, not by isolating the preview toolbar.

## Evidence

- Screenshots, before the fix: `scratchpad/sidebar-e2e/shots/` (85 images).
- Screenshots, after the fix: `scratchpad/sidebar-e2e-after/shots/` (67 images).
- Raw results: `results-*.json` in the same folders; `summarize.py` prints the tables above.
- Repeatable suite: `pnpm exec playwright test tests/sidebar.spec.ts` against any deployment, plus the two unit test files.
