# Chess Nook | Technical Design Document

| Field | Decision |
| --- | --- |
| Release | 1.0 GA · Design revision 1.0 · 19 December 2026 |
| Status | Proposed implementation baseline for engineering and QA. No build, test pass, DNS change or deployment is claimed. |
| Requirements | [Chess Nook PRD v1.0, Simplified Chinese](./Chess-Nook-PRD-v1.0-zh-CN.md) · F01–F07, R01–R03, A01–A05, T01–T20 |
| Audience | Front-end engineers, interaction designers, testers and release maintainers |
| Production origin | [https://chess.maxithome.com](https://chess.maxithome.com/) |
| Language | British English throughout the application, source and developer documentation |

**Architecture in one minute.** Deliver one static web application. A browser tab runs a single game controller. The controller checks every move with a local rules library, saves complete moves to IndexedDB and publishes immutable snapshots to React. A dedicated worker supplies optional chess analysis. Only the controller may accept a move or award a result. Two people can play on one device without fetching the engine.

**Reading guide.** Start with [system boundaries](#1-system-boundaries), [contracts](#3-domain-contracts) and [state transitions](#4-command-processing). For failure handling, see [engine isolation](#6-computer-and-hints), [storage](#7-persistence-and-recovery) and [multiple tabs](#8-concurrency-and-lifecycle). Use [verification](#12-verification-plan) and [release](#13-release-and-rollback) as the implementation checklist.

## 1. System boundaries

### 1.1 Constraints and assumptions

- Serve HTML, CSS, JavaScript, WASM, SVG, audio and licence files over HTTPS. All rules, search, state and persistence run on the device. No account, application API, database service, edge function, game clock, online opponent, chat or telemetry.
- Support one unfinished standard game per browser storage partition and origin. Retain finished games until explicitly cleared or storage is lost. A different browser, preview host or device has independent data.
- Support two local seats or a human against Easy, Medium or Hard. White always starts. Identities survive colour swaps. Assistance never alters the score.
- Treat the PRD as authoritative for behaviour. The module names, transaction protocol, initial engine budgets, storage schema and build conventions below are engineering decisions. Calibrate performance and playing strength before release.
- The initial page load and first use of uncached engine assets require connectivity. No install or service worker is required. An already loaded local game can continue during a network interruption.

### 1.2 Runtime architecture

```mermaid
flowchart TD
    P["Cloudflare Pages"] -->|"Static assets"| U["React application"]
    U -->|"Commands"| C["Game controller"]
    C -->|"View snapshots"| U
    C -->|"Legal moves and outcomes"| R["Rules adapter"]
    C -->|"Atomic changes"| D["IndexedDB repository"]
    C -->|"Request and cancel"| A["Engine adapter"]
    A <-->|"UCI text"| W["Stockfish worker"]
    C <-->|"Ownership and invalidation"| T["Other tabs"]
```

| Boundary | Owns | Contract |
| --- | --- | --- |
| React view | Focus, transient gestures, layout, accessible announcements | Render a cached snapshot. Submit intents. Never infer legality from highlighted cells. |
| Application controller | Current live session, command order, cancellation and pending commits | Publish one consistent revision at a time. Keep browser effects outside render functions. |
| Rules adapter | Chess position, legal moves, notation, repetition and outcome classification | Synchronous deterministic operations. No React, storage, clock or worker imports. |
| Repository | Durable game, history, scores, preferences and concurrency metadata | Compare expected state and commit related writes together. Expose typed failures. |
| Engine adapter | Worker lifecycle, protocol parsing, candidate selection and deadlines | Return a suggestion. The worker has no product-level write authority. |
| Browser integration | Tab ownership, visibility, navigation, sound and connectivity errors | Supply cancellable effects. No raw database objects in view state. |

The worker shares the application origin. These boundaries allocate responsibilities. They provide no security isolation for untrusted scripts. Only reviewed and pinned assets may run.

### 1.3 Decisions and trade-offs

| ID | Choice | Reason and consequence |
| --- | --- | --- |
| AD01 | React, strict TypeScript and Vite | Small static deployment. Separate build-time type checking from bundling. Use browser APIs for navigation and layout. |
| AD02 | One controller with a pure transition function and an explicit effect runner | Reproducible command traces and one place to reject stale replies. Avoid writing game state from several component effects. |
| AD03 | chess.js behind a narrow adapter | Reuse move generation and SAN. Implement the PRD's draw order, identity mapping and resignation policy explicitly. |
| AD04 | Stockfish.js lite single-threaded WASM in a dedicated classic worker | Keep calculation off the main thread without requiring shared memory or cross-origin isolation. Worker restarts have a measurable cost. |
| AD05 | IndexedDB through the small typed `idb` wrapper | Atomic settlement, unique history keys and indexed pages. Reserve localStorage for optional invalidation signals only. |
| AD06 | Web Locks for active ownership plus transactional revision checks | Fast conflict feedback and durable protection against obsolete tabs. Provide an IndexedDB lease fallback. |
| AD07 | Hash navigation and a static Cloudflare Pages project | No server routes or rewrite dependency. Preview and production data stay isolated. No GitHub Actions or workflows. |

## 2. Code organisation

Use one repository and one production bundle entry point. Commit the npm lockfile, set an exact supported Node.js patch in `.node-version` and match it in Pages. Start with a supported Node.js 24 LTS patch, React 19, chess.js 1.4 API and Stockfish 19 lite single as compatibility targets. Resolve and record exact compatible releases of all tools during the first build. These targets do not certify a tested dependency combination.

| Proposed path | Responsibility |
| --- | --- |
| `src/main.tsx`, `src/app/` | Construct services once, register lifecycle listeners, hash router, error boundary and controller subscription. |
| `src/domain/` | Readonly game types, rule facade, outcome policy, undo, scoring, notation and replay. Only `rules/chessJs.ts` imports chess.js. |
| `src/application/` | Commands, guards, state transitions, session controller and ports for clock, IDs, persistence, search and ownership. |
| `src/adapters/engine/` | Worker transport, UCI parser, readiness checks, strength profiles and cancellation. |
| `src/adapters/storage/` | Runtime decoders, IndexedDB schema, migrations, commits, history cursors and recovery. |
| `src/adapters/browser/` | Web Locks, fallback lease, BroadcastChannel, visibility, navigation and audio. |
| `src/ui/`, `src/content/en-GB/` | Screens, accessible board, controls, dialogs, fixed design tokens and reviewed English strings. |
| `public/`, `scripts/` | Static icons, `_headers`, licence notices, engine staging, asset audit and strength runner. |
| `tests/{unit,integration,e2e,fixtures,strength}/` | Position vectors, deterministic test doubles, real-browser tests, opening suite and test reports outside the deployed bundle. |

Dependencies point from UI and adapters towards application contracts and the domain. The composition root supplies concrete adapters. Enforce import boundaries in lint rules. Enable `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Prevent direct imports of database and engine packages from view modules.

Use [React's external store subscription](https://react.dev/reference/react/useSyncExternalStore) with stable `subscribe` and `getSnapshot` functions. Cache snapshots until state changes. Strict Mode mount cycles may subscribe twice without starting another worker, allocating another game or applying another result. Teardown unregisters all listeners and invalidates outstanding work.

## 3. Domain contracts

The following TypeScript excerpts specify interfaces. Runtime decoders enforce constraints at storage and worker boundaries. All stored coordinates use lower-case algebraic notation from White's perspective.

```ts
type Colour = 'w' | 'b'
type Level = 'easy' | 'medium' | 'hard'
type Seat = 'human' | 'computer' | 'p1' | 'p2'
type Scope = 'local' | `cpu:${Level}`
type Square = `${'a'|'b'|'c'|'d'|'e'|'f'|'g'|'h'}${1|2|3|4|5|6|7|8}`
type Promotion = 'q' | 'r' | 'b' | 'n'
type Move = Readonly<{ from: Square, to: Square, promotion?: Promotion }>
type Setup =
  | { kind: 'local', white: 'p1' | 'p2' }
  | { kind: 'cpu', white: 'human' | 'computer', level: Level }
type Outcome =
  | { reason: 'mate' | 'resignation', winner: Colour }
  | { reason: 'stalemate' | 'dead' | 'threefold' | 'fifty' |
              'agreement' | 'resignationNoMate', winner: null }
type Game = Readonly<{
  schema: 1
  rulesVersion: 1
  id: string
  rev: number
  setup: Readonly<Setup>
  groupId: string
  initialFen: string
  moves: readonly Move[]
  usedHint: boolean
  usedUndo: boolean
  startedAt: number
  updatedAt: number
}>
type Finished = Game & Readonly<{
  outcome: Outcome
  scope: Scope
  finishedAt: number
}>
type Expected = Readonly<{
  epoch: string
  gameId: string | null
  rev: number | null
  ownerToken: string
  dataVersion: number
}>
```

**Authoritative fields.** Store the drawn colour assignment, never `random`. Derive Black as the other seat within the chosen mode. Derive scope from mode and difficulty. Store times as UTC epoch milliseconds, formatted locally with `en-GB`. Use fresh opaque random IDs for games, groups, owners, commits and deletion epochs. A game ID is never reused, including rematches.

**Revisions.** Start `rev` at 1. Increment on every accepted game mutation, including undo, a first displayed hint flag and a non-move conclusion. Undo shortens the move list and increases the revision. The move count cannot identify a position across branches. Keep UI selections, active dialogs, worker handles, derived FEN, SAN, legal targets and orientation out of the move log.

**Invariants.** One active game or none. A completed ID cannot be active. One outcome per completed ID. Each completed game awards exactly two half-point units across its seats. A game remains in the same score group throughout. Replaying a given validated log under its rules version yields the same board, turn and automatic result. History playback never runs a live-game effect.

## 4. Command processing

### 4.1 Independent state dimensions

| Dimension | Values | Guard |
| --- | --- | --- |
| Screen | home, setup, live, result, history, replay, help, settings | A screen change cannot create a result. Only the live screen can drive a turn. |
| Turn | human, computer, finished | Derive from the validated board, setup and outcome. Never toggle on a click. |
| Interaction | idle, selected, promotion, consent, confirmation, flipping | At most one modal. A pending promotion has no effect on the board. |
| Persistence | opening, clean, writing, volatile, conflict, incompatible | Serialise writes. Permit volatile play with a persistent warning. Conflicts block mutation. |
| Search | absent, loading, ready, move, hint, failed | At most one live search. The turn and search kind must agree. |
| Ownership | reader, owner, isolated | Only the owner writes shared state. Isolated play has a separate memory store. |

```mermaid
flowchart TD
    A["Receive command"] --> B{"Allowed now?"}
    B -->|"No"| X["Ignore or explain"]
    B -->|"Yes"| C["Compute proposed state"]
    C --> D{"Durable change?"}
    D -->|"No"| E["Update interaction"]
    D -->|"Yes"| F["Commit with preconditions"]
    F -->|"Conflict"| G["Stop and reload"]
    F -->|"Storage failure"| H["Retain unsaved state"]
    F -->|"Committed"| I["Publish snapshot"]
    H --> J["Reconcile next turn"]
    I --> J
```

Commands enter one serial queue. Before an asynchronous write, derive the candidate using a private rules instance. Mark the controller busy, ignore duplicate board gestures and reject replayed action IDs. Do not retain a queued click for execution on a later turn. A pending navigation or cancellation immediately invalidates search tokens and prevents new work. Finish or abort the in-flight transaction, then reconcile the destination using its actual outcome. No worker starts from an uncommitted candidate.

### 4.2 Transition table

| Intent | Required checks | Result and effects |
| --- | --- | --- |
| Start or replace | Valid setup, ownership, explicit consent if an active game exists | Allocate an intent ID, resolve colour once and prepare the engine for CPU mode. Keep the prior game until readiness and atomic replacement succeed. Cancelled or failed setup preserves it. |
| Resume | Active ID, epoch and revision still match | Replay validated moves off-screen, publish once, derive turn and request a computer move only after entering live view. |
| Select or move | Human turn, live board, idle or selected, no blocking overlay | Select friendly piece, change selection or cancel. Match move against the current legal list. An invalid target leaves the log and turn intact. |
| Promote | Matching pending move and revision | Choose one of four legal pieces and submit one complete move. Escape, navigation or reload discards the proposal. |
| Engine completion | All §6 guards pass | Computer result enters the same move reducer as a human. A hint sets the assistance flag and renders an annotation only. |
| Undo | Active non-terminal game, eligible prior move | Invalidate search, truncate the retained line, rebuild rules, mark assistance and persist once. |
| Resign | Current human explicitly confirms | Classify opponent mating potential, then settle without fabricating a move. |
| Offer draw | Local, both players have moved, current player requests it | Lock input, name the other player and require acceptance. Decline, dismissal or refresh leaves play unchanged. |
| Rematch | Completed game, fresh intent ID | Reuse actual setup or invert seats, retain scope and current score group, allocate a new game with White to move. |
| Leave or open help | Any live turn | Cancel outstanding work, preserve committed game. Restore focus and reconcile ownership on return. |
| Reset or clear | Owner, current confirmation matching the displayed records | Execute §7 operations. Default focus on Cancel. A stale confirmation requires a fresh review. |

**Worked trace.** The human plays Black. At revision 1 the computer opens with `e2e4`, producing revision 2. The human replies `e7e5` at revision 3. Undo during search cancels revision 3 and restores the one-move line at revision 4. If the computer had already replied at revision 4, undo removes both that reply and the human move, producing revision 5. Either path leaves Black to move. A late reply for revision 3 is discarded.

### 4.3 Two forms of undo

For CPU play, locate the last move by the human seat and truncate the log immediately before it. Disable undo if no such move exists. For local play, label the last mover as requester and the other seat as approver. Bind approval to the current game ID, revision and last move. Remove exactly one ply on approval. There is no identity verification on a shared device. Retain the assistance flags even when the assisted move is later undone.

## 5. Rules, notation and scoring

### 5.1 Move pipeline

1. Initialise the [chess.js adapter](https://jhlywa.github.io/chess.js/) with the standard starting FEN in production. Custom FEN positions are test inputs only. Cache one private current position. Expose readonly square data and validated legal moves.
2. Generate verbose moves for the origin. Require the exact origin, destination and promotion choice. A human destination with multiple promotion choices opens the chooser. A missing promotion in a computer reply is invalid. No automatic queen.
3. For a normal step, evaluate on a private candidate board constructed from the current complete FEN. Maintain the separate repetition map described below. Take SAN from the successful move, capture the next complete FEN and update the repetition count. Rebuild sequentially from the initial log for restore, undo and verification.
4. Calculate the ordered outcome before scheduling another turn. Persist the complete step and any settlement atomically. Publish one board update, one sound if enabled and one accessible status change.
5. On rejection or conflict, discard the candidate without updating the cached position, SAN or count map. On a confirmed storage failure use the isolated or volatile path in §7.4.

| Rule | Implementation detail | Regression |
| --- | --- | --- |
| R01 castling | Accept king coordinates such as `e1g1`. Delegate king safety, rook movement, intervening squares and lost rights to the rules library. Animate from the before/after diff. | T05, attacked transit square, returned rook, legal castle when only the rook is attacked |
| R02 en passant | Include legal captures on empty targets. The removed pawn occupies the target file and origin rank. Derive board changes from the resulting position. | T06–T07, delayed capture, pinned pawn, both colours |
| R03 promotion | Map `q/r/b/n` to named controls. Validate and apply capture plus promotion in one step. Recompute the result after transformation. | T08, underpromotion, capture, cancellation and reload |

Never approximate king safety using the opponent's legal move list. Attack geometry differs for pinned pieces. Render check from the rules adapter. The game cannot capture a king.

### 5.2 Draw policy and priority

Use [FIDE Laws of Chess](https://handbook.fide.com/chapter/E012023) for board legality and the PRD's automatic casual draw policy. After each move, return the first matching row. Call the classifier when loading fixtures and before starting a search.

| Priority | Predicate | Result |
| --- | --- | --- |
| 1 | No legal moves and king in check | Mate, winner is the opposite colour |
| 2 | No legal moves and king safe | Stalemate |
| 3 | Proven dead position | Draw by dead position |
| 4 | Current canonical key count ≥ 3 | Automatic threefold draw |
| 5 | FEN halfmove field ≥ 100 | Automatic fifty-move draw |
| 6 | Otherwise | Continue with check indicator where applicable |

A repetition key contains piece placement, side to move, canonical castling rights and an en passant square only if a **legal** en passant capture exists. Use the first four fields of the library's standard FEN output after verifying its handling of a pinned pawn. Independently normalise the fourth field to `-` when no legal en passant move exists. Ignore both counters. Count the initial key once. A one-position clone loses repetition history, so maintain a separate count map, rebuilt from retained moves on undo and reload. The fifth FEN field resets after a pawn move or capture. Do not expose claim buttons or wait for fivefold repetition or 150 plies.

Use `isInsufficientMaterial()` behind tests for bare kings, a lone bishop or knight against a bare king, and bishop-only material with every bishop on the same square colour. Exclude kings when counting material. Two knights against a bare king do not automatically draw. For resignation, a bare opposing king cannot mate. Also honour proven dead positions. In other positions do not infer impossibility from an engine score, a lack of forced mate or a single minor piece facing other material. Rare fully blocked positions can remain unrecognised. Record fixtures, disclose this boundary in Help and review it for GA.

### 5.3 Score projection and replay

Keep the result string in White–Black order. Convert the winning colour to a seat using the saved setup, then award 2, 1 or 0 half-point units per seat for win, draw or loss. Display units divided by two. Capture value, hints, abandonment and time spent have no scoring effect.

| Example | White | Black | Stored result | Cumulative P1 / P2 |
| --- | --- | --- | --- | --- |
| Game A | P2 | P1 | 0–1 | 1 / 0 |
| Swap and draw | P1 | P2 | ½–½ | 1.5 / 0.5 |
| Reset current series | — | — | Both historical games retained | 0 / 0 |

Use a separate replay instance for each history detail. Its cursor ranges from 0 to the final ply. Step forward with a legal stored move, step back with the private replay stack, and seek by reconstructing the required prefix. Batch long seeks and cancel obsolete work. Reuse display components with a read-only controller. Resignation and agreed draws add an end marker after the last recorded move.

## 6. Computer and hints

### 6.1 Packaging and protocol

Use the [Stockfish.js browser distribution](https://github.com/nmrugg/stockfish.js) and its [UCI interface](https://backscattering.de/chess/uci/). Stage one matching pair of lite single-threaded JavaScript and WASM files into `dist/engine/<pair-digest>/`. Preserve the package basenames and adjacency, for example `stockfish-19-lite-single.js` and `stockfish-19-lite-single.wasm`. Compute the directory digest from both files. Generate the same-origin worker URL at build time. Fail the build on a missing pair, unexpected binary, licence omission or unresolved version.

Create a classic dedicated Worker directly from the staged URL only on a confirmed CPU start or resume. Never preload, module-preload or prefetch the engine on home, local, help or history paths. Do not bundle the full engine into the main chunk. Use one worker per active CPU session. Dispose it on exit, clear or abandonment. A cancelled search may require a new worker.

```mermaid
sequenceDiagram
    participant UI as Board
    participant C as Controller
    participant A as Engine adapter
    participant W as Stockfish
    C->>A: Prepare CPU game
    A->>W: uci
    W-->>A: Options and uciok
    A->>W: ucinewgame and isready
    W-->>A: readyok
    A-->>C: Ready
    C->>C: Commit game and derive turn
    C->>A: Search with ticket and moves
    A->>W: Options, readiness barrier, position, go
    W-->>A: Analysis lines and bestmove
    A-->>C: Candidate and original ticket
    alt Current and legal
        C->>C: Apply move or annotate hint
        C-->>UI: Publish new snapshot
    else Obsolete
        C->>C: Drop reply
    end
```

| Phase | Protocol and failure boundary |
| --- | --- |
| Initialise | Register listeners before sending `uci`. Parse advertised option names and ranges until `uciok`. Verify MultiPV support for the requested profile. Issue `ucinewgame` and await `readyok` after `isready`. Use an 8 s initialisation watchdog, measured separately from the 5 s P95 readiness target. |
| Prepare | When idle, set the requested MultiPV value within supported limits, reset options changed for a prior hint and await readiness. Keep the engine at full internal skill so the app controls candidate selection. Do not request extra threads. |
| Position | Send `position startpos` plus `moves` and the complete space-separated UCI move sequence when non-empty. For tests use `position fen <initial FEN> moves …`. Castling uses king coordinates and promotion appends its lower-case piece. |
| Search | Issue a single `go movetime <ms>`. Group analysis lines by depth and MultiPV rank. Extract only the first move of each principal variation. Discard incomplete, duplicate, malformed or illegal alternatives. |
| Complete | Parse exactly one `bestmove` and ignore pondering. Validate against the same snapshot. On an active position, an illegal best move, `0000` or `(none)` is an engine failure. A valid best move is the fallback if a complete candidate set is absent. Track fallback frequency in QA. |
| Cancel | Revoke the ticket before stopping work. Detach handlers, terminate a busy worker, clear timers and increment generation. A fresh worker gets its own listeners and handshake. A normal completed search can reuse its idle worker. |

### 6.2 Preventing stale moves

```ts
type SearchTicket = Readonly<{
  id: number
  generation: number
  epoch: string
  ownerToken: string
  gameId: string
  rev: number
  turn: Colour
  kind: 'move' | 'hint'
}>
type SearchReply = Readonly<{ ticket: SearchTicket, move: Move }>
interface EnginePort {
  prepare(signal: AbortSignal): Promise<void>
  search(game: Game, ticket: SearchTicket, signal: AbortSignal): Promise<SearchReply>
  dispose(): void
}
```

UCI lines carry no application request ID. Associate each listener with a worker generation and a single outstanding search. A plain `stop` can still produce `bestmove`. Never relabel that line with a new ticket. At dispatch **and again inside the serial reducer**, require an exact active ticket match, current ownership, live visible screen, matching game revision and turn, no blocking overlay and a legal move. Require a computer turn for a move and a human CPU-mode turn for a hint.

Undo, navigating away, a replacement, a hint superseded by a human move, a modal that suspends play, hiding the page and ownership loss revoke pending work. Opening Help during search cancels the calculation. Closing Help reconciles the current turn once. Repeated Hint presses coalesce. A suggestion includes origin, destination, piece and promotion, clears on move or exit and cannot play itself.

### 6.3 Initial playing profiles

| Profile | MultiPV | Search budget | Selection |
| --- | --- | --- | --- |
| Easy | 5 | 180 ms | Rank weights 30, 25, 20, 15, 10 |
| Medium | 3 | 650 ms | Rank weights 80, 15, 5 |
| Hard | 1 | 1,600 ms | Engine best move |
| Hint, any level | 1 | 900 ms | Best legal suggestion, no intentional error |

Cap MultiPV at the number of legal moves and renormalise weights for fewer candidates. Choose from the deepest complete set. Explicitly map rank 1 to the validated best move if the engine's final PV differs, removing duplicates. With one legal move return that move directly. Keep separate random sources for colour allocation and profile choice. Sample a fair bit once for Random. Use injected seeded randomness in testing. No user-visible Elo or artificial waiting.

Start a 5 s foreground deadline when the ready adapter accepts a search, including any option barrier. Check elapsed time again on reply. Suspend by cancellation on hide. On deadline, resource error, invalid output or worker crash, keep the same board and score. Announce the problem once, expose `Retry` and `Back to Home` and allow eligible undo. Retry creates a fresh worker. A failed hint leaves human moves available. A failed replacement retains the previous saved game. Never award a loss or silently change level.

## 7. Persistence and recovery

### 7.1 Physical schema

Use IndexedDB database `chess-nook`, initial database version 1. Use [idb](https://github.com/jakearchibald/idb) typed transactions. Keep the database version, record schema, rules version and application release independent. Stable IDs are strings, versions and half-points are safe non-negative integers.

| Object store | Primary key | Payload and indexes |
| --- | --- | --- |
| `control` | `'state'` | `epoch, dataVersion, ownerToken, leaseUntil, minWriterVersion, lastCommitId`. Keep the control record through clearing. |
| `active` | `'current'` | One Game. An empty store means no unfinished game. |
| `games` | `id` | Finished record. Index `[finishedAt,id]`, `[scope,finishedAt,id]`, `[setup.kind,finishedAt,id]` and `[groupId,id]`. |
| `groups` | `scope` | Current group ID per `local` or `cpu:<level>` scope. Allocate lazily. |
| `scores` | `[scope,groupId]` | Per-seat half-points, wins, draws and losses. Reserved group key `all` for the lifetime aggregate of each scope. |
| `preferences` | `'ui'` | Sound off by default, local auto-flip off, manual local orientation White by default. |
| `quarantine` | `id` | Suspect record and reason code, excluded from normal reads. Include in clear and migration policy. |

Display 20 finished games per page and read one extra row to detect a following page. Iterate the matching index in reverse with an exclusive upper cursor from the last displayed timestamp and ID. Filter by prefix using a bounded key range. A shared timestamp cannot drop a row. Reset the cursor on filter or epoch change. For all CPU levels use the mode index. Combine lifetime counters for an all-level summary. Never scan every move on the home screen.

### 7.2 Repository contract and atomic settlement

```ts
type Mutation =
  | { kind: 'start', game: Game }
  | { kind: 'update', game: Game }
  | { kind: 'finish', game: Finished }
  | { kind: 'reset', scope: Scope, nextGroupId: string }
  | { kind: 'clear', nextEpoch: string }
type Change = Readonly<{ id: string, expected: Expected, mutation: Mutation }>
type CommitResult =
  | { status: 'ok' | 'duplicate', epoch: string, dataVersion: number }
  | { status: 'conflict' | 'incompatible' }
  | { status: 'unavailable', cause: 'quota' | 'denied' | 'io' }
interface GameRepository {
  load(): Promise<{ expected: Expected, active: Game | null }>
  commit(change: Change): Promise<CommitResult>
  page(filter: Scope | 'cpu' | 'all', before?: [number, string]): Promise<readonly Finished[]>
  getFinished(id: string): Promise<Finished | null>
}
```

Prepare all chess calculations and IDs before opening a transaction. Use one read-write transaction spanning `control`, `active`, `games`, `groups` and `scores` for shared mutations. Include `quarantine` when needed. Await only transaction-bound requests inside it. Never await a worker, network, unrelated promise or animation during an active transaction. For preferences use a small separate key-level transaction with a schema check. Do not update game counters for preference changes.

**Retry identity.** Generate each change ID once before the first attempt. After verifying the epoch and ownership, recognise a matching last commit ID as an acknowledgement and read back durable state. Retrying an older conflicting change requires a fresh read. Finish operations also have the permanent unique game ID check below. If a clear response is lost, accept success only when the newly observed epoch and stored commit ID both match the original clear request.

**Finish algorithm**

1. Read control. Check compatible writer version, epoch and current ownership. Reject an obsolete owner even if the board looks identical.
2. Check the completed ID before checking the active slot. If a matching stored result and move log already exist, return that authoritative result without changing totals or deleting a newer active game. A different result for the same ID is a conflict.
3. Otherwise compare `dataVersion`, active ID and revision, group ID and scope to the expected base. Reject mismatches and refresh. Validate the candidate as one legal final step or a permitted direct conclusion.
4. Insert with `add` under the unique game ID. Increment both current group and lifetime score rows for the scope. Remove only the validated current slot. Increment `dataVersion` and record the commit ID.
5. On any failure explicitly abort the whole transaction. Await completion through `tx.done` before publishing success, notifying other tabs or showing a saved result. For an ambiguous response, reread the completion ID and control before retrying.

A crash before transaction completion can leave the previous complete position. A successful transaction leaves the full history and both score projections with no unfinished copy. Request success alone never means the multi-store operation has committed. Browser persistence is best effort, with no promise against device loss, eviction or power failure.

### 7.3 Start, reset and deletion

- **Start.** Reserve a new game and group ID in memory. Confirm replacement against the expected previous ID and revision. Once prerequisites are ready, swap the active slot and initialise the group within one transaction. Replacing an unfinished game cannot award points or create history. A failed durable replacement leaves the original intact and offers retry or cancellation.
- **Update.** Require the same game and group with `rev = previous + 1`. Write only complete actions. A visible hint flag changes once per game. Pending approvals, drag previews and incomplete promotions never persist.
- **Reset Score.** Block the active scope. For any other confirmed scope allocate a fresh group and zero projection. Preserve earlier groups, their games and lifetime totals. The next game binds to the new group.
- **Clear Game Data.** Show history count, unfinished status, any isolated damaged entries and score impact. Stop work, acquire ownership and compare the confirmation's epoch and data version. Clear active, games, groups, scores and quarantine in one transaction. Replace the epoch with a fresh ID, retain preferences and advance control. After completion drop in-memory boards, replay cursors, unsaved logs and pending tasks. Replace the route with home and broadcast invalidation. Never delete the entire database to implement clearing.
- **Failure.** An aborted clear, reset or replacement never displays success. Keep the original data and show an actionable error. Recalculate the confirmation summary after any conflict. A second tab without ownership asks the user to close or leave the active tab before destructive operations.

### 7.4 Storage failure and recovery

| Condition | Immediate response | Recovery |
| --- | --- | --- |
| Open denied or storage absent | Offer isolated memory play with `Playing without saving. Keep this tab open.` Keep persisted history and destructive controls unavailable. | On Retry load shared data. Never overwrite an unknown active slot. An isolated game has no trusted base and cannot be auto-merged. Explain this before leaving it. |
| Known mutation fails with quota or I/O error | Keep the prior durable base, failed change and subsequent legal actions in a memory journal. Mark the current board or result unsaved. | Retry after §8 ownership and base checks. If the finish was committed, adopt it. Otherwise replay and validate the journal before one atomic catch-up write. |
| Conflicting version, owner or epoch | Stop mutation, cancel search and refresh. On a changed epoch discard every cached game immediately. | A same-epoch stale journal cannot overwrite a newer board. Offer review of the unsaved line and explicit dismissal. |
| Invalid stored record | Isolate the affected item, show `This game couldn’t be restored.` Keep other history accessible. | When a safe owner can write, quarantine atomically and rebuild affected projections from validated records. Otherwise mark totals unavailable. |
| Unknown schema | Close database and disable writes. | Prompt for a compatible refresh. Do not clear, downgrade or silently initialise an empty database. |

An isolated session can continue playing in memory. Its results are explicitly temporary. Retry may reopen the shared store for the next game after the user acknowledges that unsaved play will be lost. Never present an in-memory reset as a successful deletion of inaccessible persistent storage.

For a dirty session, keep the last acknowledged base and a single unsaved game branch. Permit play, undo, Home and return within that tab. Before replacement, resetting the affected scope or starting a rematch, offer Retry or explicit discard of unsaved changes. Discard reloads the durable base and explains what remains. A confirmed clear also discards the journal. A catch-up transaction checks the original base once, verifies each intermediate action, writes the final revision and, if terminal, settles exactly once. Never show an unsaved score as a durable lifetime total.

### 7.5 Restoration and upgrades

Check record structure, enum values, ID relationships, time fields, valid start position and legal move sequence. Reconstruct in order, stopping on invalid moves, moves after a terminal state or mismatched outcomes. Direct resignations and agreements need explicit reason validation. Compare cached totals with a rebuild in integrity tests. Never trust HTML or executable data from storage.

On `versionchange` stop work and close connections. On blocked upgrade prompt the user to close older tabs. Use additive stores and versioned decoders. In an upgrade transaction copy old records into a new representation, validate counts and keys, then switch the active schema marker. Abort on error. Keep previous fields readable during the rollback window. Any retained migration copy is game data and must participate in deletion. For large changes use resumable batches with a persisted cursor and a final atomic switch, blocking live writes during conversion. Test a valid old save, corrupt save, interrupted upgrade, older reader and a forward-compatible rollback.

## 8. Concurrency and lifecycle

### 8.1 One writer per origin

Acquire the exclusive [Web Lock](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) `chess-nook:writer` with `ifAvailable: true` before live play or a shared mutation. Keep the callback promise pending until explicit release. On acquisition, set a fresh owner token in a control transaction and reload state. Never reuse a token from session storage. Reader tabs can view history. Display `This game is open in another tab.` with Retry when ownership is unavailable.

If Web Locks is absent, use a 15 s IndexedDB lease with a 5 s foreground renewal. Claim an absent or expired lease in one read-write transaction. Validate the token and unexpired lease on every change. Renew only with a matching token. A background timer may stall, so expiry triggers re-acquisition and a fresh read before accepting input. A fresh token on every transfer prevents the former owner from committing a delayed write. Heartbeats update no game counters. Never steal an existing Web Lock via the fallback path.

Send only `{ epoch, dataVersion, kind }` over [BroadcastChannel](https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API) after a durable commit. Treat the message as a cue to read again. Use a storage event with an opaque notification ID if the channel is unavailable. Correctness rests on IndexedDB checks even if all notifications are lost. Every asynchronous read also carries a local view generation so a history response received after deletion cannot repaint old data.

### 8.2 Page events

| Event | Action |
| --- | --- |
| Visibility hidden | Cancel search and gestures, silence audio and suspend input. Finish pending writes promptly. Release clean ownership after writes settle. Retain any dirty journal in memory. |
| Page shown, focus regained or restored from back/forward cache | Cover a stale board until epoch, ownership and revision are checked. Reacquire for live play. Rebind a dirty journal only if the previous durable base still matches. Resume one search if eligible. |
| Home, setup, history | Leave the live controller suspended. Release clean ownership. Do not trigger a computer response from a preview, route or replay component. |
| Clear received or local data disappears | Cancel work and invalidate cached queries, replay objects, dialogs and history navigation state. A newly initialised database receives a different epoch. |
| Page hidden for navigation or closed | Invalidate listeners and release resources where possible. Rely on per-action commits. An unload handler cannot guarantee a final asynchronous save. |

Use hash routes `#/`, `#/setup/cpu`, `#/setup/local`, `#/play`, `#/result/<id>`, `#/history`, `#/history/<id>` and `#/settings`. Help can open as a modal. Store only opaque references in navigation state. Resolve all references against current data. Unknown, deleted or missing IDs return home safely. A result route reload reads the finished record without re-running settlement. Back never undoes moves.

### 8.3 Race examples

| Event order | Resolution |
| --- | --- |
| Tab A checks revision 8, loses ownership, then receives an old worker reply after tab B has taken over | A rejects the old ticket. Even if dispatch had begun, the transaction checks the stored owner token and rejects A’s update. |
| A finishes and storage commits, but the result screen never renders | On reopen read the saved result by ID or access it through History. A repeated finish cannot increment either projection. |
| B clears data while A is suspended with a cached game | The new epoch invalidates A’s snapshot and journal. On pageshow revalidate before revealing a board. Browser-native cached pixels during restoration are outside application control. |
| A requests a replacement while the engine download fails | Revoke the preparation intent, retain the previous active slot and allow retry. A late successful download cannot replace the original game. |

## 9. Board, interaction and accessibility

### 9.1 View composition

| Component | Behaviour |
| --- | --- |
| Home and setup | Place Resume first when available. Default CPU to Easy and White. Default local to P1 White and auto-flip off. Keep the first CPU game two activations away. No required tutorial. |
| Game screen | Render player identity, colour, score, turn and full board. Use a scrollable SAN panel or drawer. Show only applicable actions. Keep the board visible when the move list grows. |
| Result and replay | Show result reason, White–Black result, named winner, current score and save state. Allow board inspection, rematch, swap or Home. Distinguish current score and all games. |
| Help and settings | Explain six pieces, special moves, check, mate, stalemate and automatic draws. Include sound, local orientation, privacy, licence information and clear controls. |
| Errors | Render reviewed English messages mapped from typed error codes. Provide retry, cancel or Home as appropriate. Never place raw exceptions, FEN or stack traces in alerts. |

Use one warm palette and locally bundled SVG pieces. Define background `#FFF8EB`, text `#30251F`, light square `#F3DCB5`, dark square `#AD7954`, primary `#245442`, primary text `#FFFFFF` and warning `#993E2C`. Use outlines on both piece sets, dots for free targets, rings for captures and a labelled double outline for check. Respect forced colours and reduced motion. Use a 160 ms default motion duration. Set sound off until enabled by a gesture and suppress sounds during replay or restoration.

### 9.2 Layout algorithm

Use CSS Grid, safe-area insets, dynamic viewport units with a height fallback and a ResizeObserver on the available container. Measure content space after safe-area padding. Calculate board size from actual space, independent of user agent.

1. Prefer a side-by-side layout when width can fit a useful square, gap and a 280–340 px panel. On a short landscape phone use a compact scrollable rail of at least 152 px. Otherwise stack seat strips around the board.
2. Let `W` and `H` be the board slot width and height after reserving controls. Set side to `min(W, H, 760px)`. Divide into eight equal CSS tracks. Keep fractional pixels. Do not independently round every square.
3. At 320×568 use 8 px side gutters for a 304 px board and 38 px cells. At 390×844 the board can reach 374 px. Target at least 36 px cells in portrait, 32 px in compact landscape and 44 px primary actions.
4. Collapse notation and secondary actions before reducing the board. At extreme zoom or tiny heights allow vertical scrolling. Never hide a rank or require horizontal scrolling to move. Resize cancels a held drag but preserves selection and the last committed move.

### 9.3 Input and focus

For zero-based visual row `r` and column `c` with White below, use file index `c` and rank `8-r`. With Black below, use file index `7-c` and rank `1+r`. File index 0 is a. Hit-test using the current board rectangle and reject points outside the half-open bounds before division. Preserve the algebraic focus square across rotations.

Use pointer capture after a valid press. Distinguish a tap from drag with a 6 CSS px displacement threshold. One gesture produces one move intent. Suppress the synthetic click following a handled drag without suppressing keyboard activation. On `pointercancel`, lost capture, second touch or release off-board, clear the drag preview. Restrict gesture overrides to the board surface, keep pinch zoom available and preserve page scrolling outside it.

Implement a [keyboard grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/) with one roving tab stop, screen-relative arrows, Enter or Space to select and move, and Escape to cancel. Provide square names, selection and legal target descriptions. Use a polite live region for turn and move changes. Give dialogs labelled names, focus containment and focus restoration. Require explicit destructive confirmation. Ignore gestures during auto-flip, provide a completion timeout and bypass animation under reduced motion. After undo orient to the restored mover.

Verify [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/) with keyboard, screen readers, zoom and contrast checks. Aim for 4.5:1 for normal text and 3:1 for large text and meaningful controls. Check outlines against both square colours. Never rely on colour alone.

## 10. Privacy, security and distribution

### 10.1 Data boundaries

- Never collect names, ages, email addresses, persistent device identifiers, player profiles, analytics or game telemetry. No application request contains moves, hints, results or saved preferences. Static engine fetching may reveal a request for the engine to the host. Describe ordinary hosting requests separately from local game data.
- Use the same origin for assets. Do not load remote fonts, analytics, ads or third-party scripts. Review Cloudflare injection settings and cookies scoped to the parent domain. A host-only application cannot remove unrelated parent-domain cookies.
- Use typed runtime validation for local records and UCI output. Render text through React escaping. Disallow user-supplied scripts, HTML, engine paths and production position injection. Keep secrets and personal test records out of the bundle, logs, traces and repository.
- Explain that anyone sharing the browser profile can see and erase history. [Browser storage](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) can be evicted. Private sessions and clearing site data can remove all games. No remote recovery is possible.

### 10.2 Static response policy

Proposed `public/_headers` for [Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/headers/). Ship external scripts and stylesheets, avoid inline handlers, and configure Vite to emit external assets with `assetsInlineLimit: 0`. Use CSS classes for states and CSSOM property changes for measured dimensions. Verify the policy against the exact worker build.

```text
/*
  Content-Security-Policy: default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self'; media-src 'self'; connect-src 'self'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/engine/*
  Cache-Control: public, max-age=31536000, immutable

/
  Cache-Control: no-cache

/index.html
  Cache-Control: no-cache
```

Allow [WASM compilation](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src) without general JavaScript dynamic evaluation. Check the [worker script response policy](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers) as well as HTML. Only use immutable caching for content-addressed assets. A worker URL returning fallback HTML can have a successful HTTP status yet fail to load. Verify MIME and actual bytes. Vite preview alone does not apply the Pages header file. Add a local static header test harness and repeat checks on preview.

### 10.3 Release materials

For every dependency record the resolved version, licence, source, applicable notices and build method. Include the chess.js BSD notice, artwork and audio rights, and the [Stockfish GPL v3 materials](https://github.com/official-stockfish/Stockfish). Make the exact corresponding engine source, modifications and build instructions retrievable via the licence screen. Test the links from an anonymous browser. Review distribution of the combined application before release. Worker separation alone does not resolve licensing obligations.

## 11. Performance and diagnostics

Measure the production build on a recorded mid-range Android phone and ordinary laptop. Use at least 20 cold samples per device at 10 Mbps down and 100 ms RTT, plus 50 interactions and 50 computer replies per level per device. Sort durations and select the nearest-rank 95th percentile. Report both devices separately.

| Metric | Measurement boundary | Gate |
| --- | --- | --- |
| Home usability | Navigation start to both mode actions accepting input | P95 ≤ 2.5 s |
| Engine readiness | Confirmed CPU start to first ready handshake | P95 ≤ 5 s |
| Selection | Pointer or keyboard activation to visible target markers | P95 ≤ 100 ms |
| Computer response | Ready search dispatch to accepted legal move | P95 ≤ 1 / 2 / 3 s for Easy / Medium / Hard |
| Transfer | Cold compressed home resources, then engine pair separately | ≤ 800 KiB and ≤ 5 MiB. No engine request for local play |
| Repeated play | 20 loops of start, undo, replace, switch mode and exit | No orphan worker, growing listener count or duplicate move |

Use local User Timing marks and browser traces in QA. Store only timing, build, profile and error codes in diagnostic summaries. Mark the first painted board change using frame callbacks and validate with trace screenshots. Include failed samples in the report. Investigate long tasks, expensive legal move generation or uncontrolled rerenders before increasing budgets. Cancel stale history reads, page results and yield during long replays. Avoid reading full history to present a score.

## 12. Verification plan

### 12.1 Tools and test boundaries

Use Vitest for pure domain and integration tests, React Testing Library for interaction, fake-indexeddb for fast transaction tests and Playwright for real browser semantics. Simulate failures with injected clocks, ID sources, engine ports and repository faults. Verify actual IndexedDB upgrades, isolation, interrupted writes, lifecycle events, worker behaviour and quota handling in browsers wherever possible. Record simulated conditions separately from real-device evidence.

Run against the production output through [Playwright webServer](https://playwright.dev/docs/test-configuration) with `reuseExistingServer: false` and `baseURL: 'http://127.0.0.1:4173'`. Start `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`. An occupied port fails the run. Use a new browser context per case and one shared context for reload and multi-tab scenarios. Seed legal scenarios via UI moves or an external test fixture writing the repository format. Exercise custom FEN in adapter tests only. Never ship a URL switch, hidden menu or global test hook for modifying a game.

| Environment | Coverage |
| --- | --- |
| Desktop | Chromium, Firefox and WebKit at 1440×900 and 1280×720. Run the full exception suite on all three. |
| Tablet emulation | Chromium and WebKit with touch at 768×1024 and 1024×768. Rotate during selection and promotion. |
| Phone emulation | Chromium and WebKit with touch at 320×568, 390×844, 844×390 and 568×320. Include error paths on both engines. |
| Physical and installed browsers | Windows Chrome, Edge and Firefox, macOS Safari, iPad and iPhone Safari, Android tablet and phone Chrome. Record current and previous stable major coverage and gaps. |
| Accessibility | Keyboard-only complete game, VoiceOver and NVDA spot checks, reduced motion, forced colours, 200% zoom, automated accessibility scan and manual contrast review. |

Run core journeys at every simulated size. Use actual devices for browser chrome, safe areas, memory pressure, interrupted gestures, sound permissions and sleep/wake. [Playwright WebKit](https://playwright.dev/docs/browsers) and device profiles cannot certify Safari on hardware.

### 12.2 Requirements to evidence

| Feature | Primary implementation owner | Acceptance |
| --- | --- | --- |
| F01 Home | Home screen and resume selector | T01, T15 |
| F02 CPU setup | CPU form and engine preparation | T01, T17 |
| F03 Local setup | Seat form and orientation controls | T01, T13, T18 |
| F04 Start | Start intent and atomic slot replacement | T01, T12, T17 |
| F05 Live game | Board grid, controller and move panel | T02–T13, T18 |
| F06 Result | Settlement transaction and rematch actions | T03, T14–T16 |
| F07 History | Cursor query and independent replay | T03, T14–T16 |
| R01 Castling, R02 en passant, R03 promotion | Rules adapter and promotion controller | T05–T08 |
| A01 Selection, A02 Hint, A03 CPU undo | Input adapter, engine and move reducer | T02, T12 |
| A04 Local approval, A05 Help | Dialog coordinator and focus manager | T13, T18 |

The PRD supplies the exact FEN and SAN fixtures. Keep them versioned under their original IDs. For every run record the build, machine, browser, scenario, expected state, actual state and evidence path.

| PRD | Design | Required assertion |
| --- | --- | --- |
| T01 · F01–F04 | §§3–4, 6 | Both fixed colours and both seeded random outcomes. White starts once. Reload preserves seats and opening. |
| T02 · F05, A01 | §§5, 9 | Tap, drag and keyboard arrive at the same legal move. Illegal action changes nothing. |
| T03 · F06–F07 | §§5, 7 | Fool's mate ends with Black winning. Reload, history and repeated completion never rescore. |
| T04 | §5 | The supplied safe but immobile king yields stalemate and one half-point per seat. |
| T05 · R01 | §5 | Test both castles, attacked transit, lost rights and restoration by undo. |
| T06 · R02 | §5 | Capture removes the correct adjacent pawn. Opportunity expires after a different move. |
| T07 · R02 | §5 | Pinned en passant is absent from both targets and the repetition key. |
| T08 · R03 | §§4–5 | Four promotions, capture variant, keyboard, cancellation and reload. Zero partial moves. |
| T09 | §5 | Initial position counts. Third occurrence on ply eight. Replay, undo and rights differences preserve correct counts. |
| T10 | §5 | 99 to 100 halfmoves, pawn and capture reset, mate taking priority over the draw. |
| T11 | §5 | Dead material examples, two-knight exception and resignation against a bare king. |
| T12 · A02–A03 | §§4, 6 | Undo before and after the reply, hint cancellation, delayed callback after replacement and Help suspension. |
| T13 · A04 | §4 | Confirm, decline, dismiss and reload both local requests. Reject computer assistance in local mode. |
| T14 | §§5, 7 | Identity scores, swapped seats, retained history, new group and independent CPU levels. |
| T15 | §§7–8 | Two tabs, blocked upgrade, invalid record, unavailable storage, dirty retry, conflict and recovery. |
| T16 | §§7–8 | Cancel and confirm clear. Verify scores, history, active slot, journal, old tab, Back and preferences. |
| T17 | §6 | Both colours at each level with real WASM. Inject missing files, illegal output, worker error and timeout. |
| T18 · A05 | §9 | Layout matrix, keyboard, accessible naming, rotation, drag cancellation, motion settings and English copy. |
| T19 | §§10–11 | Inspect bundle, requests, headers, console, licences, help and transfer budget. |
| T20 | §13 | Verify production commit, HTTPS, redirects, separate preview data, upgrade and rollback recovery. |

**Additional reliability tests.** Enumerate legal initial move trees to depths 1, 2 and 3 and expect 20, 400 and 8,902 leaves. Generate legal lines, apply undo and compare the retained prefix with a new replay. For settlement inject aborts after history insertion, first score update and active deletion. Reopen after each failure and require either the intact prior game or exactly one complete result. Simulate a lost commit response, two different terminal attempts, delayed clear notifications and delayed engine replies after undo. Test current score plus lifetime totals against a full recalculation.

### 12.3 Strength calibration

Fix a reviewed set of 30 approximately balanced opening lines and play each twice with colours reversed for Easy versus Medium and Medium versus Hard. Start the engine with the same opening history on both sides. Use the same shipped worker pair, selection code, rules and profile budgets. Run sequentially on a documented reference machine, resetting worker state per game. Record seeds, raw moves, selected ranks, fallback counts, outcomes, device, build and search timings. Time-limited search can vary across hardware even with a fixed seed.

Each stronger level must earn at least 36 points from 60 games. Score draws as 0.5. Complete all 120 games without an illegal move, crash or stall. A watchdog failure invalidates the run. Never convert a harness timeout into a chess draw. After adjusting profiles repeat the affected comparison and run the complete suite for the final candidate. At least four of five or more novice testers must identify opportunities in Easy compared with Medium. Use anonymous observation notes. Recalibrate if both levels are too difficult.

## 13. Release and rollback

### 13.1 Local gate

The following commands define the future project scripts. They are part of the design, with no test pass implied.

```bash
npm ci
npx playwright install chromium firefox webkit
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run build
npm run test:e2e
npm run test:strength
```

Make `build` clean the target, stage the verified engine pair, generate notices and a build identifier, compile the application and inspect the output. Include no source maps containing secrets, test fixtures or unpublished code. Check assets against [Pages limits](https://developers.cloudflare.com/pages/platform/limits/). Make the local artefact audit fail if workflow files exist in `.github/workflows/`. Keep local traces, screenshots, raw matchup logs and reports outside `dist`. Record the final Git commit, lockfile digest, engine digest and toolchain with the evidence. A local hook can remind contributors. Cloudflare cannot attest that a local suite ran.

### 13.2 Static delivery

| Setting | Value |
| --- | --- |
| Project and source | Suggested `chess-nook` project, GitHub repository selected through the Cloudflare GitHub App with access limited to that repository |
| Deployment | Cloudflare Pages [Git integration](https://developers.cloudflare.com/pages/configuration/git-integration/), repository root, production branch `main`, automatic deployments on |
| Build | `npm run build` with pinned Node.js and lockfile, output `dist`, public base `/` |
| Environments | Other branches produce isolated previews under [branch controls](https://developers.cloudflare.com/pages/configuration/branch-build-controls/). No production data is copied. |
| Runtime | Static files only. No Pages Functions, server Worker, remote state, runtime secret, deployment token in the repository or GitHub Actions. |

First validate the candidate locally, then push source and link the repository in Pages. For later releases, verify the final commit locally before pushing. If production is already connected, use an isolated branch preview for header and asset checks before promoting the tested revision. If a merge creates a different commit, verify that final commit locally before pushing it to production. Inspect Pages build logs and confirm that the custom domain serves the expected build identifier.

### 13.3 Canonical origin and T20

1. Inspect existing DNS records and rules for `chess.maxithome.com`. Preserve unrelated services. Add the custom hostname in [Pages Custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/) before creating DNS records.
2. Confirm the CNAME in Cloudflare-managed DNS or add `chess` → `<actual-project>.pages.dev` at the external provider. Use the assigned project hostname. Wait for activation and a certificate covering the host.
3. Enforce HTTPS for the chess host. Configure a [production-only redirect](https://developers.cloudflare.com/pages/how-to/redirect-to-custom-domain/) from the exact production Pages hostname to `https://chess.maxithome.com/`, preserving path and query. Exclude subdomains so branch previews remain usable. Verify no redirect loop. Use the canonical production URL for public links.
4. Verify HTML revalidation, headers, the correct worker and WASM MIME types, byte integrity and asset caching. Check the home and local paths with engine requests blocked. Open a CPU game as Black, verify a single legal first move, reload, finish, confirm one score, inspect history and clear in an isolated QA browser profile.
5. Seed preview data and verify it never appears at the production origin. Deploy a compatible update and reopen an existing game and a finished record on the same origin. Check that real browser refresh and Back preserve the intended state. A redirect cannot migrate existing browser storage.

### 13.4 Incidents and rollback

| Trigger | Containment | Recovery evidence |
| --- | --- | --- |
| Failed build or missing engine pair | Stop further pushes. Verify the previously served build. For an old open tab with a stale asset URL offer a safe refresh after confirming saved state. | New CPU start and existing saved game both work. |
| Illegal result, duplicated points or lost game | Suspend release promotion. Preserve the affected data in place. Do not prescribe clearing as a fix. | Regression test reproduces and fixes the issue. Both projections agree with unique history. |
| Storage migration incompatibility | Select the last production build compatible with the on-device schema. If none can read it safely, deploy a forward compatibility fix. | Existing history and active games survive without forced downgrade. |
| Broken mobile controls or production routing | Restore a known good deployment or revert only the offending hostname rule. | Check desktop, actual phone, preview isolation and canonical HTTPS. |

Use [Pages rollback](https://developers.cloudflare.com/pages/configuration/rollbacks/) to select an available successful production deployment. Rolling back assets does not undo DNS rules, local database writes or a schema upgrade. For a first release, rehearse recovery on an isolated preview before public launch. If validation fails, withhold launch until repaired. Reconcile the Git source locally, retest and push the corrective revision before resuming releases.

## 14. Delivery sequence and sign-off

| Work package | Deliverable | Exit evidence |
| --- | --- | --- |
| 1 · Establish feasibility | Lock versions, stage WASM, exercise UCI, verify licence path, headers and initial mobile timing | One legal reply on actual target hardware, readable notices, no local-mode engine fetch |
| 2 · Build domain and storage | Rules, identity mapping, commands, indexed stores, ownership and recovery | T01–T11 domain fixtures, transaction fault tests and multi-tab invariants |
| 3 · Complete both modes | Responsive screens, gestures, keyboard access, assistance, history, audio and rematches | T01–T18 browser results and physical-device observations |
| 4 · Calibrate and harden | Strength runs, novice observations, accessibility, security, migration and performance | Documented targets met, T19 and complete local suite tied to the release commit |
| 5 · Release | Native Git integration, custom hostname, production smoke checks and recovery rehearsal | T20, verified build identity, rollback target or first-launch contingency |

**GA decision.** Require evidence for T01–T20, device and strength results, no outstanding release-blocking or high-severity defects, and no unexplained intermittent failures. Record the build ID, operator, date, dependency and licence review, known limits and rollback compatibility. The remaining empirical decisions are the exact dependency pins, final playing profiles and tested browser versions. Review the rare dead-position limitation, product name and asset rights before public launch. No design review substitutes for these checks.
