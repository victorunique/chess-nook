import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react';
import { colourName, PIECE_NAMES } from '../../content/en-GB/strings';
import type { Colour, Move, Piece, PositionState, Square } from '../../domain/types';
import { pieceAssetPath } from './Icon';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

interface BoardProps {
  position: PositionState;
  orientation: Colour;
  selectedSquare: Square | null;
  lastMove: Move | null;
  hintMove: Move | null;
  readOnly?: boolean;
  onSquareActivate?: (square: Square) => void;
  onDragMove?: (from: Square, to: Square) => void;
}

interface DragState {
  from: Square; piece: Piece; startX: number; startY: number; x: number; y: number; active: boolean;
}

function visualToSquare(row: number, col: number, orientation: Colour): Square {
  const fileIdx = orientation === 'w' ? col : 7 - col;
  const rank = orientation === 'w' ? 8 - row : 1 + row;
  return `${FILES[fileIdx] ?? 'a'}${rank}` as Square;
}

function squareToVisual(square: Square, orientation: Colour): { row: number; col: number } {
  const fileIdx = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);
  return orientation === 'w' ? { row: 8 - rank, col: fileIdx } : { row: rank - 1, col: 7 - fileIdx };
}

function pointToSquare(rect: DOMRect, x: number, y: number, orientation: Colour): Square | null {
  if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return null;
  const col = Math.max(0, Math.min(7, Math.floor(((x - rect.left) / rect.width) * 8)));
  const row = Math.max(0, Math.min(7, Math.floor(((y - rect.top) / rect.height) * 8)));
  return visualToSquare(row, col, orientation);
}

function squareAriaLabel(sq: Square, piece: Piece | undefined, isTarget: boolean, isCapture: boolean, isSelected: boolean): string {
  const base = piece ? `${colourName(piece.colour)} ${PIECE_NAMES[piece.type]} on ${sq}` : `Empty square ${sq}`;
  const notes: string[] = [];
  if (isSelected) notes.push('selected');
  if (isCapture) notes.push('legal capture');
  else if (isTarget) notes.push('legal move');
  return notes.length > 0 ? `${base}, ${notes.join(', ')}` : base;
}

function moveFocusByArrow(key: string, focused: Square, orientation: Colour): Square | null {
  const { row, col } = squareToVisual(focused, orientation);
  if (key === 'ArrowUp' && row > 0) return visualToSquare(row - 1, col, orientation);
  if (key === 'ArrowDown' && row < 7) return visualToSquare(row + 1, col, orientation);
  if (key === 'ArrowLeft' && col > 0) return visualToSquare(row, col - 1, orientation);
  if (key === 'ArrowRight' && col < 7) return visualToSquare(row, col + 1, orientation);
  return null;
}

function buildSquareClass(flags: {
  isDark: boolean; isLast: boolean; isSelected: boolean; isTarget: boolean; isCapture: boolean; isCheck: boolean; isHinted: boolean;
}): string {
  const cls = ['sq'];
  if (flags.isDark) cls.push('dark');
  if (flags.isLast) cls.push('last');
  if (flags.isSelected) cls.push('sel');
  if (flags.isCapture) cls.push('capture');
  else if (flags.isTarget) cls.push('dest');
  if (flags.isCheck) cls.push('check');
  if (flags.isHinted) cls.push('hinted');
  return cls.join(' ');
}

function collectTargets(props: BoardProps): Map<Square, boolean> {
  const map = new Map<Square, boolean>();
  if (!props.readOnly && props.selectedSquare) {
    for (const m of props.position.legalMoves) {
      if (m.from === props.selectedSquare) map.set(m.to, m.isCapture || m.isEnPassant);
    }
  }
  return map;
}

interface CellProps {
  row: number; col: number; square: Square; piece: Piece | undefined;
  isFocused: boolean; className: string; ariaLabel: string; hidePiece: boolean;
  onFocus: () => void; onClick: () => void;
  onKeyDown: (ev: KeyboardEvent<HTMLButtonElement>) => void;
  onPointerDown: (ev: PointerEvent<HTMLButtonElement>) => void;
}

function SquareCell(p: CellProps): ReactElement {
  return (
    <button
      type="button" role="gridcell" data-square={p.square} className={p.className}
      tabIndex={p.isFocused ? 0 : -1} aria-label={p.ariaLabel}
      onFocus={p.onFocus} onClick={p.onClick} onKeyDown={p.onKeyDown} onPointerDown={p.onPointerDown}
    >
      {p.piece && !p.hidePiece && <img className="piece" src={pieceAssetPath(p.piece)} alt="" aria-hidden="true" draggable={false} />}
    </button>
  );
}

function BoardCoords({ orientation }: { orientation: Colour }): ReactElement {
  const cells: ReactElement[] = [];
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const sq = visualToSquare(r, c, orientation);
      cells.push(
        <div className="coord-cell" key={sq}>
          {c === 0 && <span className="coord-rank">{sq[1]}</span>}
          {r === 7 && <span className="coord-file">{sq[0]}</span>}
        </div>,
      );
    }
  }
  return <div className="board-coords" aria-hidden="true">{cells}</div>;
}

function isMoveSquare(move: Move | null, sq: Square): boolean {
  return move !== null && (move.from === sq || move.to === sq);
}

function computeCellMeta(props: BoardProps, targets: Map<Square, boolean>, r: number, c: number): {
  sq: Square; piece: Piece | undefined; className: string; ariaLabel: string;
} {
  const sq = visualToSquare(r, c, props.orientation);
  const piece = props.position.board[sq];
  const isTarget = targets.has(sq);
  const isCapture = targets.get(sq) === true;
  const interactive = !props.readOnly;
  const isSelected = interactive && props.selectedSquare === sq;
  const isCheck = props.position.inCheck && props.position.kingSquare === sq;
  const className = buildSquareClass({
    isDark: (r + c) % 2 === 1,
    isLast: isMoveSquare(props.lastMove, sq),
    isSelected, isTarget, isCapture, isCheck,
    isHinted: interactive && isMoveSquare(props.hintMove, sq),
  });
  return { sq, piece, className, ariaLabel: squareAriaLabel(sq, piece, isTarget, isCapture, isSelected) };
}

function BoardCells(p: {
  props: BoardProps; focused: Square; drag: DragState | null;
  onFocus: (sq: Square) => void; onClick: (sq: Square) => void;
  onKeyDown: (sq: Square, ev: KeyboardEvent<HTMLButtonElement>) => void;
  onStartDrag: (sq: Square, piece: Piece | undefined, ev: PointerEvent<HTMLButtonElement>) => void;
}): ReactElement {
  const targets = collectTargets(p.props);
  const rows: ReactElement[] = [];
  for (let r = 0; r < 8; r += 1) {
    const rowCells: ReactElement[] = [];
    for (let c = 0; c < 8; c += 1) {
      const m = computeCellMeta(p.props, targets, r, c);
      rowCells.push(
        <SquareCell
          key={m.sq} row={r} col={c} square={m.sq} piece={m.piece} isFocused={p.focused === m.sq}
          hidePiece={Boolean(p.drag?.active && p.drag.from === m.sq)} className={m.className} ariaLabel={m.ariaLabel}
          onFocus={() => p.onFocus(m.sq)} onClick={() => p.onClick(m.sq)}
          onKeyDown={(ev) => p.onKeyDown(m.sq, ev)} onPointerDown={(ev) => p.onStartDrag(m.sq, m.piece, ev)}
        />,
      );
    }
    rows.push(<div className="board-row" role="row" key={r}>{rowCells}</div>);
  }
  return <>{rows}</>;
}

function resolveDragDrop(
  drag: DragState, boardEl: HTMLDivElement | null, ev: PointerEvent<HTMLDivElement>, orientation: Colour,
): Square | null {
  if (!drag.active || !boardEl) return null;
  const target = pointToSquare(boardEl.getBoundingClientRect(), ev.clientX, ev.clientY, orientation);
  return target && target !== drag.from ? target : null;
}

export function Board(props: BoardProps): ReactElement {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const suppressClickRef = useRef(false);
  const [focused, setFocused] = useState<Square>('e2');
  const [drag, setDrag] = useState<DragState | null>(null);
  const onKeyDown = (sq: Square, ev: KeyboardEvent<HTMLButtonElement>): void => {
    const next = moveFocusByArrow(ev.key, sq, props.orientation);
    if (next) { ev.preventDefault(); setFocused(next); boardRef.current?.querySelector<HTMLButtonElement>(`[data-square="${next}"]`)?.focus(); }
    else if (ev.key === 'Escape' && props.selectedSquare) { ev.preventDefault(); props.onSquareActivate?.(props.selectedSquare); }
  };
  const finishDrag = (ev: PointerEvent<HTMLDivElement>, cancelled: boolean): void => {
    if (!drag) return;
    const cur = drag; setDrag(null);
    const target = cancelled ? null : resolveDragDrop(cur, boardRef.current, ev, props.orientation);
    if (!target) return;
    suppressClickRef.current = true; window.setTimeout(() => { suppressClickRef.current = false; }, 50); props.onDragMove?.(cur.from, target);
  };
  return (
    <div className="board-wrap">
      <div ref={boardRef} className="board" role="grid" aria-label="Chessboard" onPointerUp={(ev) => finishDrag(ev, false)} onPointerCancel={(ev) => finishDrag(ev, true)}
        onPointerMove={(ev) => drag && setDrag({ ...drag, x: ev.clientX, y: ev.clientY, active: drag.active || Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY) >= 6 })}>
        <BoardCells props={props} focused={focused} drag={drag} onFocus={setFocused} onKeyDown={onKeyDown}
          onClick={(sq) => { if (!suppressClickRef.current && !props.readOnly) props.onSquareActivate?.(sq); }}
          onStartDrag={(sq, piece, ev) => { if (!props.readOnly && ev.isPrimary && piece?.colour === props.position.turn) setDrag({ from: sq, piece, startX: ev.clientX, startY: ev.clientY, x: ev.clientX, y: ev.clientY, active: false }); }} />
      </div>
      <BoardCoords orientation={props.orientation} />
      {drag?.active && <img src={pieceAssetPath(drag.piece)} alt="" aria-hidden="true" className="drag-ghost" style={{ left: drag.x, top: drag.y }} />}
    </div>
  );
}
