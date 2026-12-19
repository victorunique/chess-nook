import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Icon } from './Icon';

interface MovePair {
  num: number;
  white: string;
  black: string | undefined;
  whiteIndex: number;
  blackIndex: number;
}

function pairMoves(sanHistory: readonly string[]): readonly MovePair[] {
  const pairs: MovePair[] = [];
  for (let i = 0; i < sanHistory.length; i += 2) {
    pairs.push({
      num: Math.floor(i / 2) + 1,
      white: sanHistory[i] ?? '',
      black: sanHistory[i + 1],
      whiteIndex: i,
      blackIndex: i + 1,
    });
  }
  return pairs;
}

function MoveRows({ pairs, highlightIdx }: { pairs: readonly MovePair[]; highlightIdx: number }): ReactElement {
  if (pairs.length === 0) return <small>No moves yet.</small>;
  return (
    <>
      {pairs.map((p) => (
        <div className="ply" key={p.num}>
          <i>{p.num}.</i>
          <span className={highlightIdx === p.whiteIndex ? 'now' : ''}>{p.white}</span>
          <span className={highlightIdx === p.blackIndex ? 'now' : ''}>{p.black ?? ''}</span>
        </div>
      ))}
    </>
  );
}

export function MoveList({ sanHistory, activePly }: { sanHistory: readonly string[]; activePly?: number }): ReactElement {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [away, setAway] = useState(false);
  const highlightIdx = (activePly ?? sanHistory.length) - 1;
  useEffect(() => {
    const el = scrollRef.current;
    if (el && !away) el.scrollTop = el.scrollHeight;
  }, [sanHistory.length, away]);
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
        <MoveRows pairs={pairMoves(sanHistory)} highlightIdx={highlightIdx} />
      </div>
      {away && <button type="button" className="secondary" onClick={jumpLatest}>Jump to latest</button>}
    </section>
  );
}
