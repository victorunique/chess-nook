import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Chess } from 'chess.js';

const PROFILES = {
  easy: { multiPv: 5, moveTimeMs: 180, weights: [30, 25, 20, 15, 10] },
  medium: { multiPv: 3, moveTimeMs: 650, weights: [80, 15, 5] },
  hard: { multiPv: 1, moveTimeMs: 1600, weights: [100] },
};

const QUICK_MODE = process.argv.includes('--quick');
const openings = JSON.parse(readFileSync(resolve('tests/strength/openings.json'), 'utf8'));
const activeOpenings = QUICK_MODE ? openings.slice(0, 4) : openings;
const pkg = JSON.parse(readFileSync(resolve('node_modules/stockfish/package.json'), 'utf8'));
const engineScript = resolve('node_modules/stockfish/bin', `stockfish-${pkg.buildVersion}-lite-single.js`);

function createSeededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createStockfishProc() {
  const proc = spawn(process.execPath, [engineScript], { stdio: ['pipe', 'pipe', 'pipe'] });
  let buffer = '';
  const listeners = new Set();
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      for (const fn of listeners) fn(line);
    }
  });
  const send = (cmd) => proc.stdin.write(`${cmd}\n`);
  const waitFor = (pred, timeoutMs = 15000) =>
    new Promise((res, rej) => {
      const timer = setTimeout(() => {
        listeners.delete(handler);
        rej(new Error(`UCI timeout after ${timeoutMs}ms`));
      }, timeoutMs);
      const handler = (line) => {
        if (pred(line)) {
          clearTimeout(timer);
          listeners.delete(handler);
          res(line);
        }
      };
      listeners.add(handler);
    });
  return { proc, send, waitFor, listeners };
}

function pickWeighted(candidates, weights, rng) {
  const count = Math.min(candidates.length, weights.length);
  let total = 0;
  for (let i = 0; i < count; i += 1) total += weights[i];
  const target = rng() * total;
  let acc = 0;
  for (let i = 0; i < count; i += 1) {
    acc += weights[i];
    if (target < acc) return candidates[i];
  }
  return candidates[0];
}

async function queryMove(sf, movesUci, profile, legalUcis, rng) {
  const mpv = Math.max(1, Math.min(profile.multiPv, legalUcis.length));
  sf.send(`setoption name MultiPV value ${mpv}`);
  sf.send('isready');
  await sf.waitFor((l) => l.trim() === 'readyok');

  const byDepth = new Map();
  let maxDepth = 0;
  const onInfo = (line) => {
    if (!line.startsWith('info ')) return;
    const dm = /\bdepth (\d+)\b/.exec(line);
    const pm = /\bpv ([a-h][1-8][a-h][1-8][qrbn]?)\b/.exec(line);
    if (!dm || !pm) return;
    const d = Number(dm[1]);
    const mm = /\bmultipv (\d+)\b/.exec(line);
    const r = mm ? Number(mm[1]) : 1;
    if (!byDepth.has(d)) byDepth.set(d, new Map());
    byDepth.get(d).set(r, pm[1]);
    if (d > maxDepth) maxDepth = d;
  };
  sf.listeners.add(onInfo);
  sf.send(movesUci.length ? `position startpos moves ${movesUci.join(' ')}` : 'position startpos');
  sf.send(`go movetime ${profile.moveTimeMs}`);
  const bmLine = await sf.waitFor((l) => l.startsWith('bestmove '));
  sf.listeners.delete(onInfo);

  const best = bmLine.split(/\s+/)[1];
  if (mpv <= 1) return best;
  const ranked = [best];
  const deepest = byDepth.get(maxDepth);
  if (deepest) {
    for (const [, mv] of [...deepest.entries()].sort((a, b) => a[0] - b[0])) {
      if (legalUcis.includes(mv) && !ranked.includes(mv)) ranked.push(mv);
    }
  }
  return pickWeighted(ranked, profile.weights, rng);
}

async function playGame(sf, openingMoves, whiteLevel, blackLevel, rng) {
  sf.send('ucinewgame');
  sf.send('isready');
  await sf.waitFor((l) => l.trim() === 'readyok');

  const chess = new Chess();
  const uciMoves = [...openingMoves];
  for (const uci of openingMoves) {
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }
  while (!chess.isGameOver() && chess.history().length < 240) {
    const level = chess.turn() === 'w' ? whiteLevel : blackLevel;
    const legalUcis = chess.moves({ verbose: true }).map((m) => `${m.from}${m.to}${m.promotion ?? ''}`);
    const chosen = await queryMove(sf, uciMoves, PROFILES[level], legalUcis, rng);
    if (!legalUcis.includes(chosen)) throw new Error(`Illegal engine move: ${chosen}`);
    chess.move({ from: chosen.slice(0, 2), to: chosen.slice(2, 4), promotion: chosen[4] });
    uciMoves.push(chosen);
  }
  if (chess.isCheckmate()) return chess.turn() === 'w' ? 0 : 1; // White score
  return 0.5;
}

async function runMatchup(weak, strong) {
  const sf = createStockfishProc();
  sf.send('uci');
  await sf.waitFor((l) => l.trim() === 'uciok');
  const rng = createSeededRng(20261219);
  let strongScore = 0;
  let games = 0;

  for (const op of activeOpenings) {
    const s1 = await playGame(sf, op.moves, strong, weak, rng);
    strongScore += s1;
    games += 1;
    const s2 = await playGame(sf, op.moves, weak, strong, rng);
    strongScore += 1 - s2;
    games += 1;
  }
  sf.proc.kill();
  return { weak, strong, strongScore, games };
}

async function main() {
  console.log(`[strength] Running ${QUICK_MODE ? 'quick' : 'full'} calibration (${activeOpenings.length * 2} games/matchup)...`);
  const m1 = await runMatchup('easy', 'medium');
  const m2 = await runMatchup('medium', 'hard');
  mkdirSync(resolve('reports'), { recursive: true });
  const report = { date: new Date().toISOString(), quick: QUICK_MODE, engine: pkg.version, matchups: [m1, m2] };
  writeFileSync(resolve('reports/strength-report.json'), JSON.stringify(report, null, 2));
  console.log('[strength] Results:', JSON.stringify(report.matchups));
  const minRatio = 0.6; // 36 / 60
  if (m1.strongScore / m1.games < minRatio || m2.strongScore / m2.games < minRatio) {
    console.error('[strength] FAIL: Stronger level did not reach 60% score threshold.');
    process.exit(1);
  }
  console.log('[strength] PASS: All strength matchups passed.');
}

main().catch((err) => {
  console.error('[strength] ERROR:', err);
  process.exit(1);
});
