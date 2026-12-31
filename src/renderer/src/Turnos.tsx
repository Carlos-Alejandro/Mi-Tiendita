import { Fragment, useEffect, useState } from 'react';
import type { TurnoCerrado } from '../../compartido/caja';
import { formatoPesos } from '../../compartido/dinero';
import { diaLocal, fechaLocal, horaLocal } from '../../compartido/fecha';

/** De 8:00 a.m. a 3:10 p.m.; si cerró otro día, se dice cuál */
const horario = ({ abiertoEn, cerradoEn }: TurnoCerrado) =>
  `De ${horaLocal(abiertoEn)} a ${diaLocal(abiertoEn) === diaLocal(cerradoEn) ? horaLocal(cerradoEn) : fechaLocal(cerradoEn)}`;

function Resultado({ contado, esperado }: TurnoCerrado) {
  const diferencia = contado - esperado;
  if (!diferencia) return 'Cuadra';
  return (
    <strong className={diferencia < 0 ? 'falta' : undefined}>
      {diferencia < 0 ? 'Faltan' : 'Sobran'} {formatoPesos(Math.abs(diferencia))}
    </strong>
  );
}

export function Turnos() {
  const [turnos, setTurnos] = useState<TurnoCerrado[]>();
  const [abierto, setAbierto] = useState<number>();
  const [error, setError] = useState('');

  useEffect(() => {
    window.api.caja.cerrados().then(setTurnos, (e: Error) => setError(e.message));
  }, []);

  return (
    <>
      <h1>Turnos</h1>
      {error && <p role="alert">{error}</p>}
      {turnos?.length === 0 && <p>Aquí verás cómo cerró cada turno. Todavía no se ha cerrado ninguno.</p>}
      {!!turnos?.length && (
        <table className="turnos">
          <thead>
            <tr>
              <th>Turno</th>
              <th>Cobró</th>
              <th className="num">Debía haber</th>
              <th className="num">Contó</th>
              <th className="num">Resultado</th>
              <th>
                <span className="oculto">Detalle</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {turnos.map((t) => (
              <Fragment key={t.id}>
                <tr>
                  <td>
                    {diaLocal(t.abiertoEn)}
                    <small>{horario(t)}</small>
                  </td>
                  <td>{t.cajero}</td>
                  <td className="num">{formatoPesos(t.esperado)}</td>
                  <td className="num">{formatoPesos(t.contado)}</td>
                  <td className="num">
                    <Resultado {...t} />
                  </td>
                  <td>
                    <button
                      aria-expanded={t.id === abierto}
                      aria-label={`Detalle del turno de ${t.cajero}, ${diaLocal(t.abiertoEn)}`}
                      onClick={() => setAbierto(t.id === abierto ? undefined : t.id)}
                    >
                      {t.id === abierto ? 'Ocultar' : 'Detalle'}
                    </button>
                  </td>
                </tr>
                {t.id === abierto && (
                  <tr className="detalle">
                    <td colSpan={6}>
                      <Detalle turno={t} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
      {turnos?.length === 100 && <p>Se muestran los 100 turnos más recientes.</p>}
    </>
  );
}

function Detalle({ turno: { fondo, ventas, retiros } }: { turno: TurnoCerrado }) {
  return (
    <div className="campos">
      <dl className="cuentas">
        <dt>Efectivo al empezar</dt>
        <dd>{formatoPesos(fondo)}</dd>
        <dt>Ventas en efectivo</dt>
        <dd>{formatoPesos(ventas.efectivo)}</dd>
        <dt>Ventas con tarjeta</dt>
        <dd>{formatoPesos(ventas.tarjeta)}</dd>
        <dt>Ventas por transferencia</dt>
        <dd>{formatoPesos(ventas.transferencia)}</dd>
      </dl>
      <div>
        <strong>Retiros</strong>
        {retiros.length === 0 ? (
          <p>No salió dinero del cajón.</p>
        ) : (
          <dl className="cuentas">
            {retiros.map((r) => (
              <Fragment key={r.id}>
                <dt>
                  {r.motivo}
                  {r.anulado && ' (anulado)'}
                </dt>
                <dd>{r.anulado ? <s>{formatoPesos(r.monto)}</s> : formatoPesos(r.monto)}</dd>
              </Fragment>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}
