# Chess Nook | UI and interaction design

**Version 1.0 GA · Design handover · 19 December 2026**  
British English · One warm theme · Desktop, laptop, tablet and phone · [Production destination](https://chess.maxithome.com/)

[Chinese review guide](UI-UX-zh-CN.md) · [PRD](Chess-Nook-PRD-v1.0-zh-CN.md) · [Technical design](TDD.md) · [Preview index](preview/index.html#catalogue) · [All artboards](Gallery.html)

![Home screen with woodland friends by a sunny window](screens/home.png)

**Experience goal.** Two people sharing a tablet can tell who is playing, where a piece can go and what changed after the last move. A beginner playing alone can ask for help without changing the score. At home the game feels like a picture book. During play the board gets the space.

This is the visual and interaction contract for implementation. The PRD governs product behaviour and the TDD governs durable state, game rules and worker isolation. The screens are authored design examples. The offline preview demonstrates scripted paths with temporary data. It has no rules engine, real computer opponent, audio playback or durable storage. Use the specified states below for production, including those outside the preview.

## 1. Research applied to this design

The source review used public product interfaces, official help and illustrated instructions. The following are design decisions for this product. They have not yet been validated through family usability sessions.

| Product evidence | What to keep | Adaptation for a shared screen |
| --- | --- | --- |
| [Chess.com computer setup](https://support.chess.com/en/articles/8614091-how-can-i-play-against-the-chess-com-bots) presents opponent selection, colour and assistance settings. | Put colour next to the start action. | Offer three word-labelled levels with one sentence each. Keep hints inside play. Omit ratings, locks, rewards and evaluation bars. |
| [Chess.com in-person mobile play](https://support.chess.com/en/articles/8583716-how-do-i-play-in-person-against-a-friend-on-the-app) offers fixed, animated and instant orientations. | Make the pass-and-play decision explicit. | Start fixed for side-by-side play. Offer auto-flip for passing a device. Honour reduced motion. |
| [Lichess home](https://lichess.org/) separates friend and computer actions. Its [FAQ](https://lichess.org/faq) describes repetition claims. | Make the opponent the first decision. Put advanced rules in Help. | Show two actions. Explain an automatic draw at the moment it happens. |
| [ChessKid guide](https://www.chesskid.com/learn/articles/complete-guide-to-chesskid) and [illustrated game setup](https://www.chesskid.com/learn/articles/how-to-play-fast-slow-matches-and-tournaments2) use approachable opponent choices and coaching. | Reduce apprehension for children. | Use original woodland friends on the welcome screen. Preserve recognisable Staunton-inspired silhouettes, short labels and neutral results for adults. |

No competitor artwork, avatars, screenshots, logos or source code are included.

## 2. First visit, return and navigation

| Entry | First visible action | Next step | Return behaviour |
| --- | --- | --- | --- |
| F01 First visit | Play Computer | Easy and White preselected, Start Game | Cancel returns home. No forced lesson, consent wall for analytics, registration or name field. |
| F01 Returning | Resume Game | Show mode, difficulty if relevant, move number and side to move | Restore the last committed move. A computer turn resumes once. |
| F02 Computer | Difficulty, Your colour | Show the consequence of selection before starting | Going back leaves any unfinished game intact. |
| F03 Local | Two Players, Player 1’s colour | Confirm the other seat and auto-flip state | No engine request, hint or difficulty control. |
| F04 Start | Start Game | Resolve Random once and prepare required resources | Replace an unfinished game only after consent and successful readiness. |
| F05 Play | Whose turn, legal actions | Move, use help, return home or finish | Home preserves the game. Browser Back never undoes a move. |
| F06 Result | Named winner or draw, reason and score | Same colours, swap colours, inspect final board or Home | Reopening a result cannot award points again. |
| F07 History | All games and mode filters | Open a read-only replay | Restore the filter, scroll position and original row focus. |

**Navigation.** The mark and wordmark form one Home link. Header actions are How to Play, History and Settings. On narrow screens retain labelled icons with accessible names and tooltips on focus. On short landscape screens move Home, Help and Settings into More, keeping the board stationary. Information pages use a Back control when entered from play. In-game Help uses a modal, keeping the current game mounted. Open links into deleted or missing game IDs at Home with a brief explanation.

**First visit versus resume.** One filled primary action per surface. When there is a saved game, Resume Game takes the filled treatment and both start actions become outlined. Never use an ambiguous Continue for irreversible replacement. A stale record offers recovery or dismissal and cannot trap the user on Home.

[Phone return state](screens/resume.png) · [Computer setup](screens/setup.png) · [Two-player setup](screens/local.png)

## 3. Colour, type and identity

![Colour roles, dual-tone pieces and controls](screens/palette.png)

### 3.1 Palette decisions

The physically reusable values live in [tokens.json](design/tokens.json), [tokens.css](design/tokens.css) and the [GIMP-compatible palette](design/colours.gpl). Use role names in components. Check [contrast.csv](design/contrast.csv) when combining foreground and background. Ratios were calculated from the sRGB hex values using relative luminance, rounded for display.

| Role | Token and hex | Application | Measured pair |
| --- | --- | --- | --- |
| Canvas and type | paper `#FFF8EB`, ink `#30251F` | App background and primary copy | 14.10:1 |
| Raised surfaces | surface `#FFFDF7`, muted `#705C4B` | Panels and supporting copy | 6.22:1 |
| Primary | pine `#245442`, white `#FFFFFF` | Start, turn strip, main action | 8.67:1 |
| Selected control | sage `#E2EDDE`, pine | Choice surface, current notation | 7.19:1 |
| Hover and focus | forest `#193F33`, focus `#123F37` | Hover surface, key focus rings | Focus on dark square 3.15:1 |
| Border | edge `#856B52`, line `#DFD1B9` | Edge for controls, line only for decorative divisions | Edge on surface 4.89:1 |
| Board | light `#F3DCB5`, dark `#AD7954` | Warm alternating cells | 2.79:1 between fills. Add an ink grid line. |
| Pieces | ivory `#FFFAE7`, ebony `#352820` | Keep both opposing contours in the SVGs | Fills against each other 13.61:1 |
| Move indicators | mark `#191915`, last `#FBD16F` | Dots, rings, coordinates, previous move | Mark on dark 4.73:1 |
| Warnings | danger `#993E2C`, blush `#F9E5D9` | Check, destructive action, recovery panel | 5.60:1 |

**Contrast needs shape.** Ivory on the light square measures only 1.28:1. Keep the dark contour. Retain the pale contour around the black pieces and the outer dark edge of the black king’s cross. Draw the capture ring outside the silhouette with a clear gap. The ring is low contrast directly on ebony. Use a dual light/dark stroke if overlap is unavoidable. Give both squares of the last move opposing corner brackets in addition to the honey fill. Use a dark cell boundary where the base fills meet. Keep check visible through selection.

Supplementary board fills are `#E8AE47` for a dark previous square and `#E1EDAE` for a selected square. Use these only with their corresponding shapes. They can be removed in forced-colour mode. A single fixed theme persists through OS changes.

### 3.2 Typography and geometry

| Style | Face | Size / line height, CSS px | Limits |
| --- | --- | --- | --- |
| Welcome title | Fraunces 700 | 78/82 desktop, 43/47 phone, 36/40 compact | Two lines. Allow more lines at large text settings. |
| Section title | Fraunces 700 | 36/40 desktop, 28–32/36 phone | Do not ellipsise actions or outcomes. |
| Turn and scores | Fraunces 700 | 28/33 desktop, 20/24 phone | State first. Move number can wrap below. |
| Actions | Nunito 700 | 17/22 primary, 14/18 tools | Use sentence-length accessible names for icons. |
| Body and notes | Nunito 400 | 16/23 and 14/20 | Keep lines below about 65 characters on wide screens. |
| Notation and coordinates | Nunito 700 | 16/22 SAN, 10–14 inside cells | Stable-width columns. Announce full square names to assistive technology. |

Use the bundled WOFF2 faces with `font-display: swap`, Georgia and system sans-serif fallbacks. The decorative face is reserved for headings and scores. The [font files and notices](assets/fonts/) travel together. No remote font request. Use a 4 px base, 8 px gaps inside related controls, 12–16 px between controls, 20–24 px inside cards and 32–48 px between regions. Use 14 px action radii, 24 px panel radii and a shallow 3 px lower edge for tactile emphasis. Keep the playable cells square.

**Brand and illustration.** Use [the knight mark](assets/brand/mark.svg) at 32–44 px in navigation, 24 px minimum in compact navigation, and a 16 px favicon after checking its silhouette. Keep ¼ mark width clear. The [window-seat original](assets/art/window-seat.png) is 1536×1024. Serve [the WebP](assets/art/window-seat.webp) on welcome and wide setup pages. Use a centred crop and rounded arch mask, near 1.2:1 on desktop and 1.55:1 on mobile. Keep the faces visible. The illustrated board is decorative, never a playable position. Supply empty alt text next to the visible title. Remove the illustration before shrinking the game, buttons or labels.

## 4. Layout system

![Desktop board with a selected bishop and capture target](screens/selected.png)

### 4.1 Responsive behaviour

Use available space after safe-area insets, dynamic browser chrome and text scaling. Prefer a wide composition when the slot can hold a square board, 28–46 px gap and 280–340 px rail. Switch to stacked seats when the board would become cramped. Short landscape uses a dedicated rail. These are reference sizes, not fixed device breakpoints.

| Viewport | Board and controls | What gives way first |
| --- | --- | --- |
| 1440×900 | 720 px example, 760 px maximum. Align rail top and bottom with board. | Centre with more outer margin. Avoid stretching the move list horizontally. |
| 1280×720 | Target 560–598 px board. Header 64–70 px. Compact rail with internally scrolling notation. | Reduce panel padding, then collapse Moves. |
| 1024×768 | Prefer a 600–640 px board and a 280–300 px rail when space permits. | Switch to stacked mode on zoom. |
| 768×1024 | [680 px example](screens/duo.png). Turn, top seat, board, lower seat and four tools. | Put notation in a sheet. |
| 390×844 | [374 px board](screens/board.png), 46.75 px each cell. 8 px side gutters. | Keep hints below the seats. |
| 320×568 | [304 px board](screens/small.png), 38 px cells. 48 px header, compact status and seat strips. | Compress whitespace and hide decoration. Extra notices may scroll into reach. |
| 844×390 | [356 px example](screens/black.png). Board left, scores, turn and two-by-two tools on right. | Hide header and move navigation into More. |
| 568×320 | Aim for 292 px board, 152 px minimum rail. Allow internal vertical scrolling. | Keep all eight ranks visible. Never lock orientation. |

Set the square side to `min(available width, available height, 760px)` after removing the required controls. Divide once into eight equal CSS tracks. Keep fractions. In extreme cases prefer vertical page scrolling to reducing cells below 36 px portrait or 32 px landscape. Primary controls target at least 44×44 px. Leave the hit region of every cell at full size. Preserve pinch zoom.

### 4.2 Screen hierarchy

**Welcome.** Use an approximately 1180 px centred content area with text left and artwork right. Place “A little time for chess.” above a one-line invitation. The two large actions have leading mode icons and trailing arrows. On a portrait phone show the illustration first, then the short title and actions. On short screens reduce or omit art before pushing the second action out of reach.

**Wide live view.** The left board remains stable. In the rail, show mode or level, both seats and cumulative scores, high-contrast turn strip, move list, then tools. Keep the move history in a bounded scroll area. Auto-scroll only when already at the latest move. If the reader scrolls away, show Jump to latest.

**Stacked live view.** Align upper and lower identities with their pieces. Show identity, colour name and total together. Always pair status with text such as `Your turn · White · Move 4`. Mark the active seat with an outline. Position a visible Hint or warning beneath the lower seat, without covering squares. Show Hint, Undo, Moves and More for CPU play. In local play use Undo, Flip, Moves and More. Give Undo the accessible name Request undo in local mode.

**Compact landscape.** Keep seat names readable and tools paired in rows. Reduce the top strip to the current identity and move number. Never rotate pieces sideways. If the user changes orientation halfway through a drag, cancel the drag and retain the selection and logical focus.

## 5. Component behaviour and language

### 5.1 Start and side selection

Use two labelled radio groups for CPU play and a colour group plus a switch for local play. One selection per group. Apply a dark 2 px boundary, pale fill, selected semantics and a tick or a second visible indicator. The player can select the complete label. Arrow keys move the choice and Tab moves between groups. Announce helper text changes politely.

| Selection | Visible copy or effect |
| --- | --- |
| Easy, default | Learn the moves at your own pace. |
| Medium | Watch out for simple tactics. |
| Hard | Plan a few moves ahead. |
| White | White moves first. |
| Black against computer | White moves first. The computer moves first. |
| Black for Player 1 | White moves first. Player 2 starts. |
| Random | White moves first. We’ll choose a side for you. |
| Auto-flip board, off by default | Turn the board after each move. Add “Useful when passing the device.” in Help. |

The default two-activation path is Play Computer, then Start Game. During preparation disable duplicate Start, display Preparing the computer… and keep Cancel available. Do not lose the old game during a failed start. A replacement dialog asks `Replace your unfinished game?` with Keep Playing focused and Discard & Start as the explicit action. Do not score discarded games.

### 5.2 Board language

| State | Visible encoding | Behaviour |
| --- | --- | --- |
| Rest | Flat alternating squares, thin ink divisions, centre-aligned SVG pieces within 88–91% of each cell | Coordinates remain legible on both colours. White below gives a1 at lower left. Black below gives h8 there. |
| Focus | Inset, high-contrast continuous outline, with a second light keyline against dark content | Keyboard focus moves independently of selection. |
| Selected | Pale green field and 3–4 px pine inset | Tap the piece again to cancel or tap another friendly piece to change selection. |
| Legal empty | Filled dark dot about 24% of cell width | Includes castling king destinations. |
| Capture | Dark ring about 88% of cell width, 2–4 px stroke | Includes en passant even on an empty destination. Give the accessible name of the captured piece. |
| Last move | Two honey surfaces with opposing brackets and latest SAN entry | Both origin and destination survive deselection. |
| Hint | Source selected, dashed target, plain-language sentence | Suggest one legal move. Never move a piece or charge points. |
| Check | Double red outline around the king, pale warm field and text “Check!” | Only legal escapes are marked. If also selected retain warning outline and show selection inside it. |
| Illegal target | Keep current position and selection. Provide a short explanation. | No shake, error buzzer, changed turn or scoring consequence. |
| Finished or replay | Keep the final board and last move. Suppress selection and targets. | Replace play tools with result or replay controls. |

Paint from the board upwards in this order: base, previous move, selection, pieces, targets, check, focus. Avoid colliding outlines by alternating solid, dashed and corner geometry. If targets coincide with history, suppress history brackets on those cells until selection clears. Keep coordinates readable. Use the same position for visual and accessible descriptions.

**Example.** In [the desktop reference](screens/selected.png), after `1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5` White selects c4. Empty destinations are a6, b5, b3, d3, e2, f1, d5 and e6. The ring at f7 indicates a possible capture. [The hint example](screens/hint.png) instead suggests c2–c3, without moving the pawn. These are separate interaction states.

### 5.3 Inputs and feedback

| Modality | Start | Commit | Escape route |
| --- | --- | --- | --- |
| Tap or click | Select one friendly piece. | Activate a marked destination once. | Tap the selected piece or click empty space outside the board. |
| Drag | Capture one primary pointer. Treat motion below 6 CSS px as a tap. | Release on a legal destination. Recalculate against the board rectangle, with no gaps between cells. | Release outside, second touch, lost capture, pointer cancellation or resize restores the original position. |
| Keyboard | Tab enters the board once. Arrow keys follow the screen, including after a flip. Enter or Space selects. | Enter or Space on a legal target. | Escape clears transient selection. Tab leaves the board. Do not trap focus. |
| Screen reader | Expose a labelled 8×8 grid, one roving tab stop, logical square and piece names. | Announce the completed move and next turn. | Announce cancellation once and restore the original focus. |

Never require a drag, hover, double tap or long press. Prevent a synthetic click following pointer-up from duplicating a turn. Native controls remain usable outside the board. Use one polite status region. Announce `Black bishop from f8 to c5. White to move.` once. Prefer `Your king would still be in check.` or `That piece can’t move there. Try a marked square.` over generic error messages.

### 5.4 Special actions

- **R01 Castling.** Select the king, then its marked c- or g-file square. Animate both pieces as one move. Write O-O or O-O-O. Undo restores both players’ rights from the retained history.
- **R02 En passant.** Show the capture ring, even though the destination is empty. On selection explain `You can capture the pawn beside yours on this move.` Remove the adjacent pawn only after the legal move commits.
- **R03 Promotion.** Open [Choose a piece](screens/promote.png) before changing turns. Present Queen, Rook, Bishop and Knight in that order, each with a same-colour SVG and text. Use four equal targets or a 2×2 group when labels need room. Put focus on Queen without selecting it. Closing, cancelling or refreshing leaves the prior position intact. Do not start a search until the full move commits.
- **A02 Hint.** Available to the human only on their turn against a computer. Include promotion choice if needed. Coalesce repeat requests. Clear a suggestion on play, undo or exit.
- **A03 CPU undo.** Disable until the human has played. During computer calculation stop it and remove the human move. After a reply remove both plies. A computer opening cannot be removed by itself. Ignore late replies.
- **A04 Shared undo.** Name both seats in the [approval dialog](screens/undo.png). The last mover requests it and the other player confirms. Allow removes one ply. Decline, close and refresh retain the board. Offer Draw follows the same two-person pattern after both have moved. Both seats must be present for consent.
- **Orientation.** Against the computer keep the human at the bottom. In local play default to White below. Manual Flip changes the view only. When auto-flip is on, disable manual Flip and orient towards the mover after play or undo. Keep pieces upright, block stray input for the transition and preserve the focused algebraic square.
- **More.** Group Home, How to Play, Settings and New Game first, then eligible Offer Draw. Separate Resign visually at the bottom. Require the current human to confirm by name. No computer hints in shared play.
- **A05 Help.** Show [piece movement](screens/help.png), objective, check escapes, castling, promotion, en passant, stalemate, dead material and automatic draw conditions. Explain that some rare blocked positions may not be detected. Opening Help suspends pending play. Closing restores focus and reconciles the turn once.

## 6. Endings, return visits and failure states

![Result with named winner, board result and cumulative score](screens/result.png)

### 6.1 Ending the game

Use one neutral outcome sentence, one named result, a large White–Black string and a separate identity score. Avoid victory confetti over the board, mockery, pressure to replay or lost-streak messages. Play Again retains actual colours. Swap Colours & Play reverses them while the identities keep their scores. Home returns to the start screen. Close reveals the final position and a Result action.

| Classification | Example copy |
| --- | --- |
| Mate | Player 2 wins! White is in check and can’t escape. |
| Stalemate | It’s a draw. Black has no legal move and isn’t in check. |
| Dead position | Draw. Neither side can give checkmate. |
| Threefold | Draw. The same position appeared three times. |
| Fifty moves | Draw. Each side made 50 moves without a pawn move or capture. |
| Agreement | You both agreed to a draw. |
| Resignation | Player 1 resigned. Player 2 wins. |
| No mating possibility on resignation | Draw. The other player can’t give checkmate. |

Display `1–0`, `0–1` or `½–½` in White–Black order. Always read totals by identity. If P1 wins as Black, the board result is 0–1 and P1 gains 1. After a swapped draw, P1 has 1.5 and P2 has 0.5. No points for captures or penalties for assistance. Reload, inspection and replay never change totals. If the result is unsaved, show that fact beside it, with Retry.

### 6.2 History, settings and deletion

[History](screens/history.png) lists completed games newest first, 20 per page. Offer All, Two Players, Easy, Medium and Hard. Each row includes mode or level, date, named outcome, White–Black score and an accessible opening action. Allow large labels and timestamps to wrap. Show All games statistics separately from the current series. An empty list says `No games yet. Finished games will appear here.`

[Replay](screens/replay.png) uses a separate read-only board. Label it Replay and show the original result, current step and SAN highlight. Start, Back, Next and End respect boundaries and leave New Game, Undo, Hint and Resign absent. Flip Board remains available. Return to History preserves filters and focus. Replay is silent.

[Settings](screens/settings.png) keeps sound off by default. Local board preferences are independent of human colour. Explain privacy and include asset licences. Distinguish the following operations.

| Action | Affected records | Dialog and recovery |
| --- | --- | --- |
| Reset Score | Only the selected local or difficulty series | Ask which scope before confirmation. Disable when its game is active. Explain that previous games stay in History. |
| Discard & Start | One unfinished game | Keep Playing cancels. No score, no historical row. Prepare the replacement before surrendering the current game. |
| Clear Game Data | All scopes, scores, completed games and any unfinished or damaged records in this browser | Show [count and impact](screens/clear.png). Default to Cancel. Delete All Games clears only after confirmation and preserves sound and board preferences. Never report success after a failed write. |

### 6.3 Fault design

| State | Message | Prioritised next action |
| --- | --- | --- |
| Computer preparing or thinking | Preparing the computer… / Computer is thinking… | Keep Cancel or Home reachable. Allow eligible Undo. Do not loop spoken announcements. |
| Search failed, timed out or illegal | The computer couldn’t move. | Retry or Back to Home. No forfeit and no level substitution. |
| Hint failed | We couldn’t find a hint. You can still play. | Allow ordinary moves and offer Retry. |
| Storage unavailable | Playing without saving. Keep this tab open. | [Persistent warning](screens/storage.png), Retry, explicit loss warning before leaving. |
| Another tab owns the game | This game is open in another tab. | Read-only view and Retry. Do not silently take over. |
| Old record damaged | This game couldn’t be restored. | Home or History. Leave unrelated games intact. |
| A newer version owns the data | Please refresh to open your games. | Refresh after warning about any unsaved state. Disable incompatible writes. |
| Clear failed | Your games weren’t deleted. | Retry or Cancel. No phantom empty screen. |

On privacy pages use `Games are saved only in this browser on this device. Clearing site data removes them.` Explain that private browsing and storage pressure can also remove data. Never request age, names, email, account creation or personalisation details.

## 7. Motion, access and quality gates

Use 160 ms for a move, selection transition or flip. Show legal marks immediately. Animate a move with position interpolation and no bouncing. For flips use a short crossfade between two stable coordinate maps. Respect reduced motion with an immediate update. Use no continuous idle animation, automatic music, flashes or haptics. If enabled by a user gesture, play a short wooden tap, a deeper capture tone or a soft ending pair. Do not play sounds during restore, replay or background work. Sound never carries the only cue.

Follow [WCAG 2.2](https://www.w3.org/TR/WCAG22/) and the [ARIA grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/). Aim for normal text ≥4.5:1 and large text and meaningful controls ≥3:1. Inputs have accessible names, selected states and disabled reasons. Use native dialogs with initial safe focus, background inertness, contained tab sequence and focus restoration. Escape dismisses a pending action safely. Never depend on tint alone. At 200% zoom stack or scroll vertically. Honour system forced colours, including an explicit selected state and focus outline. These are acceptance criteria, not a certification.

| Review | Acceptance evidence | PRD tests |
| --- | --- | --- |
| Opening and orientation | Two activations to default play. White starts once. Verify Black, Random, local pass and fixed views. | T01, T14 |
| Every input path | Pointer, touch and keyboard produce the same end square. Pointer cancellation, rotation and illegal drops do not commit. | T02, T18 |
| Rules in the UI | Inspect check, stalemate, castle, en passant, four promotions, dead positions, repeated positions and draw precedence. | T03–T11 |
| Consent and delayed work | Verify refusal, approval, dismissal and obsolete replies during undo, help and replacement. | T12–T13, T17 |
| Continuity and errors | Multiple tabs, interrupted writes, unsaved result, clear, score reset, recovery and replay never duplicate scores. | T14–T17 |
| Accessibility and device fit | Test all eight reference sizes, keyboard only, forced colours, reduced motion, browser zoom, VoiceOver and NVDA. Record real Safari, Android and tablet observations. | T18 |
| Asset and release checks | Validate visual resources, contrast, licences, same-origin requests, production host and no engine download in local play. | T19–T20 |

Use PRD §8 and TDD §§11–13 for performance and release evidence. Keep mode selection P95 within 2.5 s, first target feedback within 100 ms and initial compressed transfer within 800 KiB. Load only the WebP at runtime, never the PNG master, artboards or gallery. Recheck the CSS and asset policy against the actual production build.

**Family usability session.** Ask at least five novice participants to start as Black, identify who moves, find a capture, try a hint, play a shared turn, decline undo and explain what will be deleted. Observe where they hesitate without teaching the task. Record anonymous task outcomes, without names or video. Aim for four of five independent completions per routine task. Any accidental irreversible action requires redesign and a repeat check. Also run the PRD’s separate difficulty comparison. These sessions remain to be conducted.

## 8. Handover

Use [the catalogue](Gallery.html) to review all 21 reference frames and find each editable SVG. Keep SVGs in their original folder so illustration references resolve. Use the application assets in [assets](assets/), never the rendered artboards as the game board. [Asset notes](ASSETS.md) describe the formats and licence boundary. The interactive preview and artboards illustrate different states, including alternate setup selections. Exact pixel positions may differ with fonts and viewport. The production implementation must use the rules and persistence contracts in the companion TDD.
