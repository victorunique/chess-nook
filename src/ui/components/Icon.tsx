import type { ReactElement } from 'react';
import type { Piece } from '../../domain/types';

export function Icon({ name, className = 'icon' }: { name: string; className?: string }): ReactElement {
  return <img src={`/assets/icons/${name}.svg`} alt="" aria-hidden="true" className={className} />;
}

const PIECE_FILE: Readonly<Record<Piece['type'], string>> = Object.freeze({
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
});

export function pieceAssetPath(piece: Piece): string {
  const side = piece.colour === 'w' ? 'white' : 'black';
  return `/assets/pieces/${side}-${PIECE_FILE[piece.type]}.svg`;
}
