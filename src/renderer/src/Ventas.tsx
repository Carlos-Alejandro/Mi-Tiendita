import { useCallback, useEffect, useState } from 'react';
import type { Venta } from '../../compartido/caja';
import { formatoPesos } from '../../compartido/dinero';
import { fechaLocal } from '../../compartido/fecha';
import { CancelarVenta } from './CancelarVenta';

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
      {error && <p role="alert">{error}</p>}
      {ventas?.length === 0 && <p>Todavía no hay ventas.</p>}
      {!!ventas?.length && (
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Productos</th>
              <th>Cobró</th>
              <th>Pago</th>
              <th className="num">Total</th>
              <th>
                <span className="oculto">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {ventas.map((v) => (
              <tr key={v.id} className={v.cancelada ? 'inactivo' : undefined}>
                <td className="fecha">{fechaLocal(v.creadaEn)}</td>
                <td>
                  {v.articulos.map((a, i) => (
                    <div key={i}>
                      {a.cantidad} × {a.nombre} ({a.presentacion})
                    </div>
                  ))}
                </td>
                <td>{v.cajero}</td>
                <td className="metodo">{v.metodoPago}</td>
                <td className="num">{formatoPesos(v.total)}</td>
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
            ))}
          </tbody>
        </table>
      )}
      {ventas?.length === 100 && <p>Se muestran las 100 ventas más recientes.</p>}
    </>
  );
}
