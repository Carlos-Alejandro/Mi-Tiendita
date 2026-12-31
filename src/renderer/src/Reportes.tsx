import { useEffect, useState } from 'react';
import { formatoPesos } from '../../compartido/dinero';
import { PERIODO, type Reporte, type ReporteProducto } from '../../compartido/reportes';

const ORDENES = {
  'Más ganancia': (a, b) => b.ganancia - a.ganancia,
  'Más vendidos': (a, b) => b.piezas - a.piezas,
  'Menos vendidos': (a, b) => a.piezas - b.piezas,
} satisfies Record<string, (a: ReporteProducto, b: ReporteProducto) => number>;

const MAXIMO = 50;
const numero = (n: number) => Number(n.toFixed(3));

export function Reportes() {
  const [reporte, setReporte] = useState<Reporte>();
  const [orden, setOrden] = useState<keyof typeof ORDENES>('Más ganancia');
  const [error, setError] = useState('');

  useEffect(() => {
    window.api.reportes.productos().then(setReporte, (e: Error) => setError(e.message));
  }, []);

  if (!reporte) return error ? <p role="alert">{error}</p> : null;

  const { productos, diasConVentas } = reporte;
  const ingreso = productos.reduce((s, p) => s + p.ingreso, 0);
  const ganancia = productos.reduce((s, p) => s + p.ganancia, 0);
  const comprar = productos
    .filter((p) => p.comprarYa)
    .sort((a, b) => (a.proveedor ?? '\uffff').localeCompare(b.proveedor ?? '\uffff', 'es'));
  // En "más" solo tiene sentido lo que se vendió; en "menos", lo que aún se ofrece
  const lista = productos
    .filter((p) => (orden === 'Menos vendidos' ? p.activo : p.piezas > 0))
    .sort(ORDENES[orden]);

  return (
    <>
      <h1>Reportes</h1>
      {diasConVentas === null ? (
        <p>Todavía no hay ventas que reportar.</p>
      ) : (
        <>
          <dl className="resumen">
            <div>
              <dt>Vendido en {PERIODO} días</dt>
              <dd>{formatoPesos(ingreso)}</dd>
            </div>
            <div>
              <dt>Ganancia</dt>
              <dd>{formatoPesos(ganancia)}</dd>
            </div>
          </dl>
          <p>La ganancia es lo cobrado menos el costo de lo vendido. No descuenta renta, sueldos, pérdidas ni impuestos.</p>

          <h2>Qué comprar hoy</h2>
          {diasConVentas < 14 && (
            <p>Hay menos de dos semanas de ventas: toma las cantidades solo como referencia.</p>
          )}
          {comprar.length === 0 ? (
            <p>Según lo que se vende, nada urge por ahora.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Proveedor</th>
                  <th className="num">Stock</th>
                  <th className="num">Se acaba en</th>
                  <th className="num">Pide (piezas o kilos)</th>
                </tr>
              </thead>
              <tbody>
                {comprar.map((p) => (
                  <tr key={p.id}>
                    <td>{p.nombre}</td>
                    <td>
                      {p.proveedor ?? 'Sin proveedor'}
                      {p.telefono && <small>{p.telefono}</small>}
                    </td>
                    <td className="num">
                      {numero(p.stock)}
                      {p.stock < 0 && <small className="descuadre">Vendiste más de lo registrado: cuéntalo</small>}
                    </td>
                    <td className="num">{p.stock <= 0 ? 'Agotado' : `${p.diasParaAgotarse} días`}</td>
                    <td className="num">
                      <strong>{p.sugerido}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h2>Cómo va cada producto</h2>
          <div role="group" aria-label="Ordenar productos" className="opciones ordenes">
            {(Object.keys(ORDENES) as (keyof typeof ORDENES)[]).map((o) => (
              <button key={o} aria-pressed={o === orden} onClick={() => setOrden(o)}>
                {o}
              </button>
            ))}
          </div>
          {orden === 'Menos vendidos' && (
            <p>Un producto agotado varios días parece que se vende poco. Revisa sus movimientos antes de dejar de comprarlo.</p>
          )}
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                <th className="num">Vendido (piezas o kilos)</th>
                <th className="num">Ganancia</th>
                <th className="num">Ganas por cada $100</th>
                <th className="num">Stock</th>
              </tr>
            </thead>
            <tbody>
              {lista.slice(0, MAXIMO).map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.nombre}
                    {p.costo === 0 && <small className="descuadre">Sin costo: su ganancia sale inflada</small>}
                  </td>
                  <td className="num">{numero(p.piezas)}</td>
                  <td className="num">{formatoPesos(p.ganancia)}</td>
                  <td className="num">{p.margen === null ? 'Sin ventas' : formatoPesos(Math.round(p.margen * 100))}</td>
                  <td className="num">{numero(p.stock)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {lista.length > MAXIMO && <p>Se muestran los primeros {MAXIMO} de {lista.length}.</p>}
        </>
      )}
    </>
  );
}
