import { useEffect, useState } from 'react';
import type { Corte } from '../../compartido/caja';
import { aCentavos, formatoPesos } from '../../compartido/dinero';
import { fechaLocal } from '../../compartido/fecha';
import { BotonAyuda } from './Ayuda';

export function CerrarTurno({ onVolver, onCerrado }: { onVolver: () => void; onCerrado: () => void }) {
  const [turno, setTurno] = useState<Corte | null>(null);
  const [texto, setTexto] = useState('');
  const [contado, setContado] = useState<number>();
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    window.api.caja.turno().then(setTurno, (e: Error) => setError(e.message));
  }, []);

  function comparar() {
    const c = aCentavos(texto);
    setError(c === null ? 'Escribe el efectivo que contaste en pesos, por ejemplo 1250.50' : '');
    setContado(c ?? undefined);
  }

  async function cerrar() {
    setOcupado(true);
    try {
      await window.api.caja.cerrar(contado!);
      onCerrado();
    } catch (e) {
      setError((e as Error).message);
      setOcupado(false);
    }
  }

  if (!turno) return error ? <p role="alert">{error}</p> : null;
  const diferencia = contado === undefined ? 0 : contado - turno.esperado;

  return (
    <form
      className="angosto"
      onSubmit={(e) => {
        e.preventDefault();
        comparar();
      }}
    >
      <h1>Cerrar turno de {turno.cajero}</h1>
      <p>Abierto: {fechaLocal(turno.abiertoEn)}</p>
      {contado === undefined ? (
        <>
          <label>
            Efectivo que contaste en el cajón ($)
            <input inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus />
            <small>Cuenta todo, también el efectivo con el que empezaste.</small>
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="acciones">
            <button type="submit" className="principal">
              Comparar
            </button>
            <button type="button" onClick={onVolver}>
              Volver a la caja
            </button>
          </div>
        </>
      ) : (
        <>
          <dl className="cuentas">
            <dt>Efectivo al empezar</dt>
            <dd>{formatoPesos(turno.fondo)}</dd>
            <dt>Ventas en efectivo</dt>
            <dd>{formatoPesos(turno.ventas.efectivo)}</dd>
            {turno.retirado > 0 && (
              <>
                <dt>Retiros</dt>
                <dd>{formatoPesos(-turno.retirado)}</dd>
              </>
            )}
            <dt>Debe haber</dt>
            <dd>{formatoPesos(turno.esperado)}</dd>
            <dt>Contaste</dt>
            <dd>{formatoPesos(contado)}</dd>
          </dl>
          <p className={`resultado ${diferencia ? 'descuadre' : ''}`} role="status">
            {diferencia === 0 && 'El efectivo cuadra.'}
            {diferencia < 0 && `Faltan ${formatoPesos(-diferencia)}.`}
            {diferencia > 0 && `Sobran ${formatoPesos(diferencia)}.`}
          </p>
          {diferencia !== 0 && <BotonAyuda tema="corte">¿Qué reviso?</BotonAyuda>}
          <dl className="cuentas">
            <dt>Ventas con tarjeta</dt>
            <dd>{formatoPesos(turno.ventas.tarjeta)}</dd>
            <dt>Ventas por transferencia</dt>
            <dd>{formatoPesos(turno.ventas.transferencia)}</dd>
          </dl>
          {error && <p role="alert">{error}</p>}
          <div className="acciones">
            <button type="button" className="principal" disabled={ocupado} onClick={() => void cerrar()}>
              Cerrar turno
            </button>
            <button type="button" disabled={ocupado} onClick={() => setContado(undefined)}>
              Contar otra vez
            </button>
          </div>
        </>
      )}
    </form>
  );
}
