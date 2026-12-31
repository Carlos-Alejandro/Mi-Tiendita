import { useState } from 'react';
import type { Venta } from '../../compartido/caja';
import { formatoPesos } from '../../compartido/dinero';
import { BotonAyuda } from './Ayuda';
import { CampoPin } from './CampoPin';

export function CancelarVenta({ venta, onCerrar }: { venta: Venta; onCerrar: (cancelada: boolean) => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  async function cancelar() {
    try {
      await window.api.ventas.cancelar({ id: venta.id, pinDueno: pin });
      onCerrar(true);
    } catch (e) {
      setError((e as Error).message);
      setPin('');
    }
  }

  return (
    <form
      className="angosto"
      onKeyDown={(e) => e.key === 'Escape' && onCerrar(false)}
      onSubmit={(e) => {
        e.preventDefault();
        void cancelar();
      }}
    >
      <h1>¿Cancelar la venta de {formatoPesos(venta.total)}?</h1>
      <p>
        {venta.metodoPago === 'efectivo'
          ? 'Devuelve ese efectivo de la caja.'
          : 'Haz también la devolución en la terminal o en el banco: la app no la hace.'}{' '}
        Los productos regresan al stock.
      </p>
      <CampoPin
        etiqueta="PIN del dueño"
        valor={pin}
        onCambio={(p) => {
          setPin(p);
          setError('');
        }}
        autoFocus
      />
      <BotonAyuda tema="cancelar">¿No está el dueño?</BotonAyuda>
      {error && <p role="alert">{error}</p>}
      <div className="acciones">
        <button type="submit" className="principal">
          Cancelar venta
        </button>
        <button type="button" onClick={() => onCerrar(false)}>
          No cancelar
        </button>
      </div>
    </form>
  );
}
