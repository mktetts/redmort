import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

interface Props {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * In-game confirmation on a parchment scroll. Reddit's webview does not allow window.confirm/alert,
 * so every "are you sure?" goes through this dialog instead.
 */
export function ConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onCancel]);

  // Portalled to <body> so a grid layout (the lobby) can't capture it.
  return createPortal(
    <div className="modal-backdrop confirm-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={onCancel}>
      <div className="modal confirm-modal" onClick={e => e.stopPropagation()}>
        <h2 id="confirm-title">{title}</h2>
        <p className="muted">{message}</p>
        <div className="modal-actions">
          <button className="primary-btn" onClick={onConfirm}>
            {confirmLabel}
          </button>
          <button ref={cancelRef} className="ghost-btn" onClick={onCancel}>
            Stay
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
