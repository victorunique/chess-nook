import { useEffect, useRef, useState, type ReactElement } from 'react';
import { PIECE_TITLES, PROMOTION_LABELS } from '../../content/en-GB/strings';
import type { MoveLogEntry } from '../../domain/types';
import { Icon } from './Icon';

interface MovePair {
  num: number;
  white: MoveLogEntry | undefined;
  black: MoveLogEntry | undefined;
  whiteIndex: number;
  blackIndex: number;
}

function pairMoves(moveLog: readonly MoveLogEntry[]): readonly MovePair[] {
  const pairs: MovePair[] = [];
  for (let i = 0; i < moveLog.length; i += 2) {
    pairs.push({
      num: Math.floor(i / 2) + 1,
      white: moveLog[i],
      black: moveLog[i + 1],
      whiteIndex: i,
      blackIndex: i + 1,
    });
  }
  return pairs;
}

function moveTargetLabel(entry: MoveLogEntry): string {
  if (entry.castle === 'kingside') return 'O-O';
  if (entry.castle === 'queenside') return 'O-O-O';
  return entry.to;
}

function MoveCell({ entry, isNow }: { entry: MoveLogEntry | undefined; isNow: boolean }): ReactElement {
  if (!entry) return <span className="mv-cell" />;
  const target = moveTargetLabel(entry);
  const suffix = entry.isMate ? '#' : entry.isCheck ? '+' : '';
  return (
    <span className={`mv-cell ${isNow ? 'now' : ''}`} title={entry.san}>
      <span className="mv-piece">{PIECE_TITLES[entry.piece]}</span>
      {entry.isCapture ? <span className="mv-cap"> × {target}</span> : <><span className="mv-sep"> - </span><span className="mv-sq">{target}</span></>}
      {entry.promotion && <span className="mv-promo">={PROMOTION_LABELS[entry.promotion]}</span>}
      {suffix && <span className="mv-check">{suffix}</span>}
    </span>
  );
}

function MoveRows({ pairs, highlightIdx }: { pairs: readonly MovePair[]; highlightIdx: number }): ReactElement {
  if (pairs.length === 0) return <small>No moves yet.</small>;
  return (
    <>
      {pairs.map((p) => (
        <div className="ply" key={p.num}>
          <i>{p.num}.</i>
          <MoveCell entry={p.white} isNow={highlightIdx === p.whiteIndex} />
          <MoveCell entry={p.black} isNow={highlightIdx === p.blackIndex} />
        </div>
      ))}
    </>
  );
}

export function MoveList({ moveLog, activePly }: { moveLog: readonly MoveLogEntry[]; activePly?: number }): ReactElement {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [away, setAway] = useState(false);
  const highlightIdx = (activePly ?? moveLog.length) - 1;
  useEffect(() => {
    const el = scrollRef.current;
    if (el && !away) el.scrollTop = el.scrollHeight;
  }, [moveLog.length, away]);
  const onScroll = (): void => {
    const el = scrollRef.current;
    if (el) setAway(el.scrollHeight - el.scrollTop - el.clientHeight > 24);
  };
  const jumpLatest = (): void => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    setAway(false);
  };
  return (
    <section className="box moves" aria-label="Move list">
      <div className="spread"><h3>Moves</h3><Icon name="list" /></div>
      <div className="scroll" ref={scrollRef} onScroll={onScroll}>
        <MoveRows pairs={pairMoves(moveLog)} highlightIdx={highlightIdx} />
      </div>
      {away && <button type="button" className="secondary" onClick={jumpLatest}>Jump to latest</button>}
    </section>
  );
}
