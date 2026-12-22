import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { cx } from '../lib/utils';

interface Props {
  label: string;
  onClose: () => void;
  children: ReactNode;
  /** `full` : plein écran, contenu en haut pour rester visible au-dessus du clavier. */
  size?: 'full' | 'auto';
}

/** Panneau modal basé sur <dialog> : focus piégé et touche Échap gérés par le navigateur. */
export function Sheet({ label, onClose, children, size = 'auto' }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  // Synchrone : iOS n'ouvre le clavier que si le focus a lieu pendant le geste.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cx(
        'anim-monte mx-auto mb-0 w-full max-w-lg overflow-y-auto overscroll-contain bg-fond',
        size === 'full'
          ? 'mt-0 h-dvh max-h-none pt-[env(safe-area-inset-top)] sm:my-auto sm:h-auto sm:rounded-3xl'
          : 'mt-auto max-h-[92dvh] rounded-t-3xl sm:mb-auto sm:rounded-3xl',
      )}
    >
      <div className="p-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">{children}</div>
    </dialog>
  );
}

export function ConfirmSheet(props: {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  extra?: ReactNode;
}) {
  return (
    <Sheet label={props.title} onClose={props.onClose}>
      <h2 className="text-xl font-bold">{props.title}</h2>
      <div className="mt-2 text-doux">{props.body}</div>
      <div className="mt-5 flex flex-col gap-2">
        {props.extra}
        <button className="btn-danger" onClick={props.onConfirm}>
          {props.confirmLabel}
        </button>
        <button className="btn-second" onClick={props.onClose}>
          Annuler
        </button>
      </div>
    </Sheet>
  );
}
