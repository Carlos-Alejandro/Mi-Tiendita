import { Fragment, useCallback, useEffect, useState } from 'react';
import type { Venta } from '../../compartido/caja';
import { formatoPesos } from '../../compartido/dinero';
import { diaLocal, horaLocal } from '../../compartido/fecha';
import { unidadDe } from '../../compartido/producto';
import { Aviso } from './Ayuda';
import { CancelarVenta } from './CancelarVenta';

/** 250 g, 1.5 kg o 3; "Pieza" se omite porque es lo normal */
function cuanto({ cantidad, presentacion }: Venta['articulos'][number]) {
  if (unidadDe(presentacion) === 'kilo') return cantidad < 1 ? `${Math.round(cantidad * 1000)} g` : `${cantidad} kg`;
  return /^pieza$/i.test(presentacion.trim()) ? `${cantidad}` : `${cantidad} ${presentacion}`;
}

export function Ventas() {
  const [ventas, setVentas] = useState<Venta[]>();
  const [cancelando, setCancelando] = useState<Venta>();
  const [imprimiendo, setImprimiendo] = useState(false);
  const [error, setError] = useState('');

  const cargar = useCallback(
    () => window.api.ventas.recientes().then(setVentas, (e: Error) => setError(e.message)),
    [],
  );
  useEffect(() => void cargar(), [cargar]);

  async function imprimir(ventaId: string) {
    setError('');
    setImprimiendo(true);
    try {
      await window.api.impresion.ticket({ ventaId });
    } catch (e) {
      setError((e as Error).message);
    }
    setImprimiendo(false);
  }

  if (cancelando) {
    return (
      <CancelarVenta
        venta={cancelando}
        onCerrar={(cancelada) => {
          setCancelando(undefined);
          if (cancelada) void cargar();
        }}
      />
    );
  }

  return (
    <>
      <h1>Ventas</h1>
      <Aviso>{error}</Aviso>
      {ventas?.length === 0 && <p>Todavía no hay ventas.</p>}
      {!!ventas?.length && (
        <table className="ventas">
          <thead>
            <tr>
              <th>Hora</th>
              <th>Productos</th>
              <th>Cobró</th>
              <th className="num">Total</th>
              <th>
                <span className="oculto">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {ventas.map((v, i) => {
              const dia = diaLocal(v.creadaEn);
              const previa = ventas[i - 1];
              const anterior = previa && diaLocal(previa.creadaEn);
              return (
                <Fragment key={v.id}>
                  {dia !== anterior && (
                    <tr className="dia">
                      <th scope="rowgroup" colSpan={5}>
                        {dia}
                      </th>
                    </tr>
                  )}
                  <tr className={v.cancelada ? 'inactivo' : undefined}>
                    <td className="hora">{horaLocal(v.creadaEn)}</td>
                    <td>
                      <ul className="articulos">
                        {v.articulos.map((a, n) => (
                          <li key={n}>
                            <strong>{cuanto(a)}</strong> {a.nombre}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td>{v.cajero}</td>
                    <td className="num">
                      <strong>{formatoPesos(v.total)}</strong>
                      <small className="metodo">{v.metodoPago}</small>
                    </td>
                    <td>
                      {v.cancelada ? (
                        'Cancelada'
                      ) : (
                        <div className="acciones-fila">
                          <button disabled={imprimiendo} onClick={() => void imprimir(v.id)}>
                            Imprimir ticket
                          </button>
                          <button onClick={() => setCancelando(v)}>Cancelar venta</button>
                        </div>
                      )}
                    </td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
      {ventas?.length === 100 && <p>Se muestran las 100 ventas más recientes.</p>}
    </>
  );
}
