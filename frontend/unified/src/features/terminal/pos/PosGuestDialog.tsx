import { useState } from 'react';
import { PosDialog } from './PosDialog';

type PosGuestDialogProps = {
  initialName: string;
  onAccept: (name: string) => void;
  onClose: () => void;
};

export function PosGuestDialog({ initialName, onAccept, onClose }: PosGuestDialogProps) {
  const [name, setName] = useState(initialName);
  const trimmed = name.trim();
  const valid = trimmed.length >= 1 && trimmed.length <= 120;

  return (
    <PosDialog
      titleId="pos-guest-dialog-title"
      title="Nombre de invitado"
      description="Obligatorio. El nombre se registra en la orden para identificar al cliente que recogerá el pedido."
      onClose={onClose}
      className="pos-guest-dialog"
    >
      <form
        className="pos-dialog-search"
        onSubmit={(event) => {
          event.preventDefault();
          if (valid) onAccept(trimmed);
        }}
      >
        <div className="form-field">
          <label htmlFor="pos-guest-name">Nombre del invitado</label>
          <input
            id="pos-guest-name"
            type="text"
            maxLength={120}
            required
            value={name}
            autoFocus
            onChange={(event) => { setName(event.target.value); }}
          />
        </div>
        <p className="field-hint">Obligatorio, máximo 120 caracteres. No se permiten órdenes sin nombre.</p>
      </form>
      <div className="auth-dialog-actions">
        <button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
        <button
          type="button"
          disabled={!valid}
          onClick={() => onAccept(trimmed)}
        >
          Aceptar
        </button>
      </div>
    </PosDialog>
  );
}
