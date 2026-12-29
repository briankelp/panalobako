# PanaloBaKo?

[Open the PCSO checker](https://briankelp.github.io/panalobako/) or [download the standalone HTML file](https://briankelp.github.io/panalobako/PanaloBaKo.html) to use offline. Save the file and open it in a browser. Scan an upright photo, use the camera on HTTPS, or type a line of numbers. Use **Draw history** to filter the archive by game or date. Complete scans with a matching draw show a comparison automatically. Confirm the game, printed draw date and **every** line before relying on a result. Use **Edit ticket** to correct the reading. A result button selects its game and date. The checker highlights matches, including lower prize categories.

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

## Scanning printed tickets

Use the printed terminal receipt. Keep all six digit pairs on a single horizontal line, with the draw date in view. The [PCSO terminal printing requirements, page 72](https://www.pcso.gov.ph/pcsofiles/bidding/2022/09/BAC20220912001.pdf#page=72) distinguish these rows from serial numbers and transaction details. A [published Ultra Lotto receipt](https://x.com/binotblabla/status/1050361622869331970) illustrates the older start and end date layout.

Hold the ticket steady for auto capture or tap **Take photo**. The preview runs the digit detector twice per second at up to 640 pixels, with three consecutive stable readings required for hands-free capture. You can also drop or paste an image on the home screen. The browser can open JPEG, PNG and HEIC/HEIF photos. For a hard-to-read receipt, rotate it upright or drag around the printed row and select **Scan crop**. Cropping replaces the displayed lines on a successful scan. Recheck game and date after cropping. The scanner aligns the two readers by the printed position of each line and uses A/B/C markers to leave space for missed plays. Review the line count and add missed lines manually. You can paste several lines at once with six numbers per line.

- Local contrast filtering reduces the pink security background. The angle of the printed rows guides automatic straightening. A geometric detector finds six pairs of printed digits and checks the gaps to reject longer serials.
- A small neural network trained on synthetic font samples reads the digits. A separate [Tesseract.js](https://github.com/naptha/tesseract.js) pass reads ticket text. Game suggestions can come from the text, the Ultra logo layout or a number above 55. Glare, torn digits, unusual fonts and perspective can still lead to wrong suggestions. Check all fields.
- The scanner never selects a reading based on the winning numbers. It may leave disputed digits blank. Only a valid line and a matching game and date can produce a comparison.
- Photos, OCR text and entries stay in the tab. Local storage holds the public draws and theme preference. The hosted app requests static files and a public draw archive. The standalone version contains its own models and archive and can run without a connection.

## Recognition performance

The checker uses a compact digit classifier plus the quantized English LSTM from Tesseract.js. The hosted build loads text recognition on demand, chooses the SIMD core where supported, and reuses one worker for up to 45 seconds after a scan. It starts loading the text reader while opening the image. A separate WebAssembly worker handles HEIC when native decoding fails. The standalone download includes the portable scalar OCR core to keep a single compatible copy.

This follows the [Tesseract.js performance guidance](https://github.com/naptha/tesseract.js/blob/master/docs/performance.md). We also considered [PaddleOCR mobile recognition](https://paddlepaddle.github.io/PaddleX/3.8/en/pipeline_usage/tutorials/ocr_pipelines/OCR.html). The English PP-OCRv5 mobile recognizer alone is listed at 7.5 MB and needs an inference runtime and text regions. The existing Tesseract data file is about 3 MB compressed. These are package sizes, not an accuracy comparison. No remote inference service is used.

## Draw data and hosting

GitHub Pages serves `main /docs`. The [daily workflow](https://github.com/briankelp/panalobako/actions/workflows/draws.yml) reads the [PCSO search results table](https://www.pcso.gov.ph/searchlottoresult.aspx) every ten minutes from 9:07 PM to 11:57 PM Philippine time and hourly outside that window. When the search page is unavailable or missing a scheduled game, the updater checks [PCSO LottoMatik](https://lottomatik.pcso.gov.ph/lotto-results) for missing results. The search table takes priority. Failed reads retry once after 30 seconds. Missing scheduled games generate a warning so partial publications can still be saved. [GitHub may delay or drop scheduled jobs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). It commits validated public results and updates the offline file, then requests a Pages rebuild. The initial 830 draws came from the monthly archives covering December 2025 through December 25, 2026. No paid OCR, application server, database or private keys are required.

PCSO does not grant cross-origin access to GitHub Pages, so the refresh button reads the published archive, including jackpot and winner data when available. The visible page rechecks the archive every five minutes when waiting for a scheduled result and every thirty minutes otherwise. It also checks on returning after a minute away. The time displayed is the last successful browser check. A complete unedited scan waiting for a result is checked automatically once its exact draw arrives. Scheduled jobs can be delayed or paused, and PCSO can change its page format. If a draw is missing, enter the winning numbers from PCSO. Download a fresh offline copy for new draws.

## Development

Use Node 24.5 or newer and npm.

```sh
npm ci
npm test
npm run dev
```

Open http://localhost:3000. Restart after changes. For the browser suite, install Chromium with `npx playwright install chromium` or set `CHROMIUM_PATH` to an existing executable, then run `npm run test:browser`. It exercises desktop and mobile layouts, a synthetic three-line receipt, a tilted camera stream, archive filters, and offline operation.

Run `npm run build` and commit the generated `docs/` files with source changes. Run `npm run refresh` for an immediate archive update. License details are in [docs/licenses.txt](docs/licenses.txt). The [HEIC decoder](https://github.com/discourse/jSquash) is included as a separate module, replaceable through the build script.

To reproduce the digit model, run `npm ci`, `node generate.js`, and `python train.py` from the training directory with NumPy and scikit-learn installed. Font availability affects the results. Only synthetic glyphs are used in training. Keep personal tickets outside this public repository.
