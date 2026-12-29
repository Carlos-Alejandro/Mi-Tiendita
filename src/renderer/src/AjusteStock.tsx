import { useCallback, useEffect, useRef, useState } from 'react';
import type { Movimiento } from '../../compartido/compras';
import type { Producto } from '../../compartido/producto';
import { fechaLocal } from '../../compartido/fecha';

const TIPOS: Record<Movimiento['tipo'], string> = {
  venta: 'Venta',
  compra: 'Compra',
  cancelacion: 'Venta cancelada',
  merma: 'Merma',
  ajuste: 'Ajuste',
};

const redondear = (n: number) => Number(n.toFixed(3));

export function AjusteStock({ producto, onCerrar }: { producto: Producto; onCerrar: () => void }) {
  const [stock, setStock] = useState(producto.stock);
  const [tipo, setTipo] = useState<'merma' | 'conteo'>('conteo');
  const [texto, setTexto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const enviando = useRef(false);

  const cargar = useCallback(
    () => window.api.inventario.movimientos(producto.id).then(setMovimientos, (e: Error) => setError(e.message)),
    [producto.id],
  );
  useEffect(() => void cargar(), [cargar]);

  const cantidad = /^(\d+(\.\d{1,3})?|\.\d{1,3})$/.test(texto.trim()) ? Number(texto) : null;
  const queda = cantidad === null ? null : tipo === 'conteo' ? cantidad : stock - cantidad;

  async function guardar() {
    if (enviando.current) return;
    setAviso('');
    if (cantidad === null) return setError('Escribe la cantidad, por ejemplo 12');
    setError('');
    enviando.current = true;
    try {
      const nuevo = await window.api.inventario.ajustar({
        productoId: producto.id,
        motivo,
        ajuste: tipo === 'conteo' ? { tipo, contado: cantidad } : { tipo, perdido: cantidad },
      });
      setAviso(nuevo === stock ? 'El conteo coincide; no hubo cambios.' : 'Stock actualizado.');
      setStock(nuevo);
      setTexto('');
      setMotivo('');
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    }
    enviando.current = false;
  }

  return (
    <>
      <form
        className="angosto"
        onKeyDown={(e) => e.key === 'Escape' && onCerrar()}
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        <h1>Ajustar stock de {producto.nombre}</h1>
        <p className="dato">
          Según el sistema hay <strong>{redondear(stock)}</strong>
        </p>
        <div role="group" aria-label="Qué pasó" className="metodos">
          <button type="button" aria-pressed={tipo === 'conteo'} onClick={() => setTipo('conteo')}>
            Conté y hay otra cantidad
          </button>
          <button type="button" aria-pressed={tipo === 'merma'} onClick={() => setTipo('merma')}>
            Se dañó, caducó o se perdió
          </button>
        </div>
        <label className="separado">
          {tipo === 'conteo' ? 'Cuántas piezas o kilos contaste' : 'Cuántas piezas o kilos se perdieron'}
          <input
            inputMode="decimal"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              // El aviso del ajuste anterior no debe parecer del que se está escribiendo
              setAviso('');
              setError('');
            }}
            autoFocus
          />
          {queda !== null && <small>El stock quedará en {redondear(queda)}.</small>}
        </label>
        <label>
          Motivo (opcional)
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </label>
        {error && <p role="alert">{error}</p>}
        {aviso && <p role="status">{aviso}</p>}
        <div className="acciones">
          <button type="submit" className="principal">
            Guardar ajuste
          </button>
          <button type="button" onClick={onCerrar}>
            Volver a Productos
          </button>
        </div>
      </form>

      {movimientos.length > 0 && (
        <>
          <h2>Movimientos</h2>
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Qué pasó</th>
                <th className="num">Cambio</th>
              </tr>
            </thead>
            <tbody>
              {movimientos.map((m) => (
                <tr key={m.id}>
                  <td>{fechaLocal(m.creadoEn)}</td>
                  <td>
                    {TIPOS[m.tipo]}
                    {m.motivo && `: ${m.motivo}`}
                  </td>
                  <td className="num">
                    {m.cantidad > 0 && '+'}
                    {redondear(m.cantidad)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {movimientos.length === 50 && <p>Se muestran los 50 movimientos más recientes.</p>}
        </>
      )}
    </>
  );
}
