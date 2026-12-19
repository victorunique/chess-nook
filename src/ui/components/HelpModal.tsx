import type { ReactElement } from 'react';
import { COPY } from '../../content/en-GB/strings';
import { DialogFrame } from './DialogFrame';

const PIECE_GUIDE = [
  { file: 'white-king.svg', title: 'King', text: 'One square in any direction. Keep your king safe.' },
  { file: 'white-queen.svg', title: 'Queen', text: 'Move straight or diagonally any number of open squares.' },
  { file: 'white-rook.svg', title: 'Rook', text: 'Move along a row or column any number of open squares.' },
  { file: 'white-bishop.svg', title: 'Bishop', text: 'Move diagonally any number of open squares.' },
  { file: 'white-knight.svg', title: 'Knight', text: 'Two squares one way, then one across. Knights can jump over pieces.' },
  { file: 'white-pawn.svg', title: 'Pawn', text: 'Move forwards one square (or two from the start). Capture diagonally.' },
] as const;

function SpecialRulesSection(): ReactElement {
  return (
    <div className="stack">
      <p><strong>Castling:</strong> Select your king, then tap its square two steps towards an unmoved rook when the path is clear and safe.</p>
      <p><strong>En passant:</strong> When an opposing pawn advances two squares beside yours, you may capture it diagonally on the very next turn.</p>
      <p><strong>Promotion:</strong> A pawn reaching the far rank promotes to a Queen, Rook, Bishop or Knight.</p>
      <p><strong>Check, Checkmate &amp; Draws:</strong> You must get out of check. If no legal move escapes check, it is checkmate. Stalemate, threefold repetition, 50 moves without a pawn move or capture, and proven dead positions end in an automatic draw.</p>
      <p><small>{COPY.deadPositionNote}</small></p>
    </div>
  );
}

export function HelpModal({ open, onClose }: { open: boolean; onClose: () => void }): ReactElement | null {
  return (
    <DialogFrame open={open} title="How to Play" onClose={onClose}>
      <p>White always moves first. Tap or click a piece to see its legal squares. Dots show empty squares and rings show captures.</p>
      <div className="stack">
        {PIECE_GUIDE.map((item) => (
          <div className="bookrow" key={item.title}>
            <img src={`/assets/pieces/${item.file}`} alt="" aria-hidden="true" />
            <div><strong>{item.title}</strong><p>{item.text}</p></div>
          </div>
        ))}
      </div>
      <div className="rule" />
      <SpecialRulesSection />
      <button type="button" className="primary" onClick={onClose}>Back to Chess Nook</button>
    </DialogFrame>
  );
}
