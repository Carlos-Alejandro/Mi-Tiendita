import { useState } from 'react';
import type { Corte } from '../../compartido/caja';
import { aCentavos } from '../../compartido/dinero';

export function AbrirTurno({ cajero, onAbierto }: { cajero: string; onAbierto: (c: Corte) => void }) {
  const [fondo, setFondo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function abrir() {
    setError('');
    const centavos = aCentavos(fondo);
    if (centavos === null) return setError('Escribe con cuánto efectivo empiezas; si no hay, pon 0');
    setOcupado(true);
    try {
      onAbierto(await window.api.caja.abrir(centavos));
    } catch (e) {
      setError((e as Error).message);
      setOcupado(false);
    }
  }

  return (
    <form
      className="angosto"
      onSubmit={(e) => {
        e.preventDefault();
        void abrir();
      }}
    >
      <h1>Abrir turno de {cajero}</h1>
      <p>El turno empieza ahora y termina cuando cuentes el dinero del cajón.</p>
      <label>
        Efectivo en el cajón al empezar ($)
        <input inputMode="decimal" value={fondo} onChange={(e) => setFondo(e.target.value)} autoFocus />
        <small>El cambio con el que arrancas. Si no hay, escribe 0.</small>
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="acciones">
        <button type="submit" className="principal" disabled={ocupado}>
          Abrir turno
        </button>
      </div>
    </form>
  );
}
