# Chess Nook

**A little time for chess.**  
Play standard chess against the computer or share a screen with family and friends - entirely inside your browser.

- **Production site:** [https://chess.maxithome.com/](https://chess.maxithome.com/)
- **Source repository:** [https://github.com/victorunique/chess-nook](https://github.com/victorunique/chess-nook)

---

## Project Background

Chess Nook is a calm, warm, zero-account web chess application designed for children, beginners, and casual adult players on desktop, laptop, tablet, and phone browsers. Everything runs locally on the device: chess rules, computer opponent analysis (Stockfish WASM in a Web Worker), and durable game history (IndexedDB). There are no accounts, ads, trackers, remote APIs, or game clocks.

## Architecture Overview

```text
React UI & Accessible 8x8 Board (src/ui/)
        |  Typed Commands        ^  Immutable ViewSnapshots (useSyncExternalStore)
        v                        |
Serial Game Controller & State Machine (src/application/)
   |                  |                        |
   v                  v                        v
Domain & Rules    IndexedDB Repository    Stockfish UCI Worker
(src/domain/)     (src/adapters/storage/) (src/adapters/engine/)
```

- **`src/domain/`**: Pure, deterministic TypeScript chess rules (`chess.js` isolated behind `src/domain/rules/chessJs.ts`), FIDE move legality, ordered draw policy (mate > stalemate > proven dead position > automatic threefold repetition > 50-move draw), identity-based half-point scoring, replay reconstruction, and strict runtime decoders.
- **`src/application/`**: Single serial command queue, `useSyncExternalStore` snapshot publisher, stale search ticket rejection, hash router (`#/`, `#/setup/cpu`, `#/setup/local`, `#/play`, `#/result/<id>`, `#/history`, `#/history/<id>`, `#/settings`), and volatile memory fallback.
- **`src/adapters/storage/`**: Typed `idb` wrapper for IndexedDB (`chess-nook` v1) with single-transaction atomic game settlement, cursor-based history pagination, corrupt record quarantine, and group vs lifetime score projections.
- **`src/adapters/engine/`**: Lazy-loaded Stockfish 18 lite single-threaded WASM inside a classic dedicated Web Worker, staged into content-addressed `/engine/<digest>/`. Never downloaded during Two Players mode.
- **`src/adapters/browser/`**: Web Locks (`chess-nook:writer`) with IndexedDB lease fallback, BroadcastChannel cross-tab invalidation, and procedural Web Audio sound synthesis (off by default).
- **`src/ui/` & `src/content/en-GB/`**: Single warm theme, British English copy, local WOFF2 typography (`Fraunces`, `Nunito`), ARIA 8x8 keyboard grid, tap/drag input, and native `<dialog>` modals.

## Design Principles

- **Privacy by construction**: Zero third-party scripts, remote fonts, analytics, or network game storage.
- **Strict layer isolation**: Enforced via ESLint import boundaries, TypeScript `strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`, and zero `any`.
- **Small, verifiable units**: Every source function is kept under 30 lines with cyclomatic complexity under 10, verified by unit, integration, mutation, and real-browser Playwright tests.
- **Local verification before push**: No GitHub Actions or `.github/workflows/` are used.

## Setup & Build Instructions

Requires Node.js 24 LTS (pinned in `.node-version`) and npm.

```bash
npm ci
npx playwright install chromium firefox webkit
```

Start local development server:

```bash
npm run dev
```

Build static production bundle (cleans `dist/`, stages Stockfish WASM pair, compiles app, generates third-party licence notices, and runs `audit-dist.mjs`):

```bash
npm run build
```

Preview the production `dist/` output locally:

```bash
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

## Testing Instructions

Run the complete local verification gate before pushing:

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:mutation
npm run build
npm run test:e2e
npm run test:strength
```

For a faster strength smoke run during local iteration:

```bash
node scripts/run-strength.mjs --quick
```

## Deployment Instructions (Cloudflare Pages)

1. Verify all local tests and `npm run build` pass, and confirm `.github/workflows/` does not exist.
2. Push the verified `main` commit to `https://github.com/victorunique/chess-nook`.
3. In Cloudflare Dashboard -> **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git**:
   - Authorise only `victorunique/chess-nook`.
   - **Project name:** `chess-nook`
   - **Production branch:** `main`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Environment:** Static files only (no Pages Functions or secrets).
4. In **Custom domains**, add `chess.maxithome.com` and verify the CNAME record pointing `chess` to `<project>.pages.dev`.
5. Configure a **Bulk Redirect** from the production `<project>.pages.dev` hostname only (with **Include subdomains** disabled so branch previews remain isolated) to `https://chess.maxithome.com/` preserving path and query.

## Usage Examples

- **Play Computer**: Click **Play Computer**, pick **Easy / Medium / Hard** and **White / Black / Random**, then click **Start Game**. Use **Hint** for a legal suggestion or **Undo** to take back your last turn.
- **Two Players**: Click **Two Players**, choose **Player 1's colour**, optionally toggle **Auto-flip board**, and click **Start Game**. Use **Flip**, **Undo** (with opponent approval), or **More -> Offer Draw / Resign**.
- **History & Replay**: Open **History** to filter completed games and step through any game move by move in read-only **Replay** mode.
- **Keyboard Play**: Press `Tab` to enter the board, move with Arrow keys, press `Enter` or `Space` to select/move, and `Escape` to cancel.

## Licences

Third-party notices, including Stockfish (GPL-3.0), `chess.js` (BSD-2-Clause), `idb` (ISC), React (MIT), and Fraunces/Nunito (SIL OFL 1.1), are generated into `dist/licences/` at build time and linked from the in-app **Settings** screen.
