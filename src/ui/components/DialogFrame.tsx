import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { Icon } from './Icon';

export function DialogFrame({
  open, title, onClose, children,
}: { open: boolean; title: string; onClose: () => void; children: ReactNode }): ReactElement | null {
  const ref = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);
  if (!open) return null;
  return (
    <dialog ref={ref} aria-labelledby="dialog-heading" onCancel={(ev) => { ev.preventDefault(); onClose(); }}>
      <div className="stack">
        <div className="spread">
          <h2 id="dialog-heading">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
