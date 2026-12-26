# PanaloBaKo?

A private, mobile-friendly PCSO ticket checker. Scan an upright photo, use the camera on HTTPS, or type a line of numbers. Check the game, printed draw date and **every** line before comparing. A result button selects its game and date. The checker highlights matches, including lower prize categories.

## What counts

Each standard or Lucky Pick line has six distinct integers. Order does not matter. Three matches qualify for Category IV, four for Category III, five for Category II, and six for a possible share of the jackpot. Prize pools and winning shares vary. Only PCSO can validate a ticket and confirm its value. Keep the original and verify even a negative result.

The links below are PCSO's game rules. Typical draws are at 9 PM Philippine time. The app uses actual draw dates, allowing for holiday or schedule changes.

| Game | Number range | Usual draw days |
| --- | --- | --- |
| [Lotto 6/42](https://www.pcso.gov.ph/Games/Lotto/Lotto642.aspx) | 1–42 | Tue, Thu, Sat |
| [Mega Lotto 6/45](https://www.pcso.gov.ph/Games/Lotto/MegaLotto645.aspx) | 1–45 | Mon, Wed, Fri |
| [Super Lotto 6/49](https://www.pcso.gov.ph/Games/Lotto/SuperLotto649.aspx) | 1–49 | Tue, Thu, Sun |
| [Grand Lotto 6/55](https://www.pcso.gov.ph/Games/Lotto/GrandLotto655.aspx) | 1–55 | Mon, Wed, Sat |
| [Ultra Lotto 6/58](https://www.pcso.gov.ph/Games/Lotto/UltraLotto658.aspx) | 1–58 | Tue, Fri, Sun |

Check advance draws one at a time. System bets, digit games, barcode validation, purchases and prize claims are outside the supported flow. The sample image is a synthetic test fixture.

## Data and privacy

- A single serverless Worker serves the app and reads the [PCSO results table](https://www.pcso.gov.ph/SearchLottoResult.aspx) on demand. A warm instance reuses its response for five minutes. No scheduler, database, account API, third-party OCR service or paid key is needed.
- The browser bundles [Tesseract.js](https://github.com/naptha/tesseract.js) with its local WebAssembly engine and English model. The Worker serves these files on the same origin. Ticket pixels, extracted text and your picks stay in the tab. The app saves only public draw rows in local storage. Clear the photo or close the tab when finished.
- Public results are limited to PCSO's default table and draws previously seen on this device. A small dated snapshot from PCSO (retrieved 2026-12-26) is included so matching dates can still be checked if refresh fails. No result is substituted across dates or games. If the exact draw is missing, check the official site and enter its winning numbers yourself. Manual comparisons are labeled.
- The public HTML format may change, and PCSO may delay results or restrict automated access. Check the dates shown. Update the parser in `src/results.js` and its tests if the table changes. The scanner conservatively skips unclear lines and ambiguous dates. A clear, well-lit crop of the number lines works best.

## Run locally

Use Node 24.5 or newer with npm.

```sh
npm ci
npm test
npm run dev
```

Open http://localhost:3000. The development command builds once and serves the same Worker through a Node adapter. Restart after edits. Run `npm run build` to generate `dist/server/index.js`. Third-party license texts are served at `/licenses.txt`.

## Hosting

The private Sites deployment uses the tracked project manifest and the generated Worker. GitHub holds the source. A GitHub push alone does not deploy it.

For a separate Cloudflare Workers Free deployment, use the included `wrangler.jsonc` with the [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/). Run `npm ci`, then `npx wrangler deploy` in an authenticated account. A standard workers.dev URL can be public, so configure access controls if needed. Stay on the Free plan and review [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) before deploying. Hosting quotas and account access rules can change.
