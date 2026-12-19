import type { ReactElement } from 'react';
import type { GameController } from '../../application/controller';
import type { ActiveModal, ViewSnapshot } from '../../application/types';
import { PROMOTION_LABELS, scopeLabel, seatLabel } from '../../content/en-GB/strings';
import type { Promotion } from '../../domain/types';
import { DialogFrame } from './DialogFrame';
import { HelpModal } from './HelpModal';
import { Icon, pieceAssetPath } from './Icon';
import { MoveList } from './MoveList';

const PROMO_ORDER: readonly Promotion[] = ['q', 'r', 'b', 'n'];

function PromotionModal({ modal, controller }: { modal: Extract<ActiveModal, { kind: 'promotion' }>; controller: GameController }): ReactElement {
  return (
    <DialogFrame open title="Choose a piece" onClose={() => controller.cancelModal()}>
      <p>Choose which piece your pawn becomes.</p>
      <div className="promos">
        {PROMO_ORDER.map((p, idx) => (
          <button key={p} type="button" autoFocus={idx === 0} onClick={() => void controller.choosePromotion(p)}>
            <img src={pieceAssetPath({ type: p, colour: modal.colour })} alt="" aria-hidden="true" />
            <span>{PROMOTION_LABELS[p]}</span>
          </button>
        ))}
      </div>
      <button type="button" className="secondary" onClick={() => controller.cancelModal()}>Cancel</button>
    </DialogFrame>
  );
}

function MoreMenuModal({ snapshot, controller }: { snapshot: ViewSnapshot; controller: GameController }): ReactElement {
  const game = snapshot.activeGame;
  const canOfferDraw = Boolean(game && game.setup.kind === 'local' && game.moves.length >= 2);
  const setupRoute = game?.setup.kind === 'local' ? 'setupLocal' : 'setupCpu';
  return (
    <DialogFrame open title="More" onClose={() => controller.cancelModal()}>
      <div className="menu">
        <button type="button" onClick={() => controller.navigate({ name: 'home' })}><Icon name="home" />Home</button>
        <button type="button" onClick={() => controller.openModal({ kind: 'help' })}><Icon name="book" />How to Play</button>
        <button type="button" onClick={() => controller.navigate({ name: 'settings' })}><Icon name="settings" />Settings</button>
        <button type="button" onClick={() => controller.navigate({ name: setupRoute })}><Icon name="next" />New Game</button>
        {canOfferDraw && <button type="button" onClick={() => controller.requestOfferDraw()}><Icon name="flag" />Offer Draw</button>}
        <div className="rule" />
        <button type="button" className="danger-text" onClick={() => controller.requestResign()}><Icon name="flag" />Resign</button>
      </div>
    </DialogFrame>
  );
}

interface ConfirmSpec {
  title: string; body: string; cancelLabel: string; confirmLabel: string; danger?: boolean; onConfirm: () => void;
}

function ConfirmModal({ spec, onCancel }: { spec: ConfirmSpec; onCancel: () => void }): ReactElement {
  return (
    <DialogFrame open title={spec.title} onClose={onCancel}>
      <p>{spec.body}</p>
      <div className="actions">
        <button type="button" className="secondary" autoFocus onClick={onCancel}>{spec.cancelLabel}</button>
        <button type="button" className={spec.danger ? 'delete' : 'primary'} onClick={spec.onConfirm}>{spec.confirmLabel}</button>
      </div>
    </DialogFrame>
  );
}

function buildConfirmSpec(snapshot: ViewSnapshot, controller: GameController): ConfirmSpec | null {
  const m = snapshot.modal;
  if (m.kind === 'replace') {
    return {
      title: 'Replace your unfinished game?',
      body: 'Starting a new game will discard your current unfinished game without scoring it.',
      cancelLabel: 'Keep Playing', confirmLabel: 'Discard & Start', danger: true,
      onConfirm: () => void controller.confirmReplaceGame(),
    };
  }
  if (m.kind === 'localUndo') {
    return {
      title: 'Allow undo?',
      body: `${seatLabel(m.approver)}, allow ${seatLabel(m.requester)} to take back their move?`,
      cancelLabel: 'Decline', confirmLabel: 'Allow Undo',
      onConfirm: () => void controller.approveLocalUndo(),
    };
  }
  if (m.kind === 'offerDraw') {
    return {
      title: 'Offer a draw?',
      body: `${seatLabel(m.approver)}, ${seatLabel(m.requester)} is offering a draw.`,
      cancelLabel: 'Decline', confirmLabel: 'Accept',
      onConfirm: () => void controller.approveOfferDraw(),
    };
  }
  return buildDestructiveConfirmSpec(snapshot, controller);
}

function buildDestructiveConfirmSpec(snapshot: ViewSnapshot, controller: GameController): ConfirmSpec | null {
  const m = snapshot.modal;
  if (m.kind === 'resign') {
    return {
      title: `${seatLabel(m.seat)}, resign this game?`,
      body: 'Resigning ends the game immediately and awards the result to your opponent.',
      cancelLabel: 'Cancel', confirmLabel: 'Resign', danger: true,
      onConfirm: () => void controller.confirmResign(),
    };
  }
  if (m.kind === 'resetScore') {
    return {
      title: `Reset ${scopeLabel(m.scope)} score?`,
      body: 'This starts a new score series from 0-0. Your finished games will stay in History.',
      cancelLabel: 'Cancel', confirmLabel: 'Reset Score',
      onConfirm: () => void controller.confirmResetScore(m.scope),
    };
  }
  if (m.kind === 'clearData') {
    const activeNote = snapshot.activeGame ? ', your unfinished game' : '';
    const dmgNote = snapshot.quarantineCount > 0 ? `, and ${snapshot.quarantineCount} damaged record(s)` : '';
    return {
      title: 'Clear Game Data?',
      body: `This permanently deletes ${snapshot.historyCount} finished game(s)${activeNote}${dmgNote}, and resets all scores. Sound and board preferences stay saved.`,
      cancelLabel: 'Cancel', confirmLabel: 'Delete All Games', danger: true,
      onConfirm: () => void controller.confirmClearData(),
    };
  }
  return null;
}

export function Modals({ snapshot, controller }: { snapshot: ViewSnapshot; controller: GameController }): ReactElement | null {
  const m = snapshot.modal;
  if (m.kind === 'none') return null;
  if (m.kind === 'help') return <HelpModal open onClose={() => controller.cancelModal()} />;
  if (m.kind === 'promotion') return <PromotionModal modal={m} controller={controller} />;
  if (m.kind === 'more') return <MoreMenuModal snapshot={snapshot} controller={controller} />;
  if (m.kind === 'moves') {
    return (
      <DialogFrame open title="Moves" onClose={() => controller.cancelModal()}>
        <MoveList sanHistory={snapshot.activePosition?.sanHistory ?? []} />
      </DialogFrame>
    );
  }
  const spec = buildConfirmSpec(snapshot, controller);
  return spec ? <ConfirmModal spec={spec} onCancel={() => controller.cancelModal()} /> : null;
}
