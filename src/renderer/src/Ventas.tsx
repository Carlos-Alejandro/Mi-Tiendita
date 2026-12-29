import { useCallback, useEffect, useState } from 'react';
import type { Venta } from '../../compartido/caja';
import { formatoPesos } from '../../compartido/dinero';
import { fechaLocal } from './fecha';

export function Ventas() {
  const [ventas, setVentas] = useState<Venta[]>();
  const [error, setError] = useState('');

  const cargar = useCallback(
    () => window.api.ventas.recientes().then(setVentas, (e: Error) => setError(e.message)),
    [],
  );
  useEffect(() => void cargar(), [cargar]);

  async function cancelar(id: string) {
    setError('');
    try {
      if (await window.api.ventas.cancelar(id)) await cargar();
    } catch (e) {
      setError((e as Error).message);
    }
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
                <td>{fechaLocal(v.creadaEn)}</td>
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
                <td>{v.cancelada ? 'Cancelada' : <button onClick={() => void cancelar(v.id)}>Cancelar</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {ventas?.length === 100 && <p>Se muestran las 100 ventas más recientes.</p>}
    </>
  );
}
