import { useState } from 'react';
import type { Proveedor } from '../../compartido/compras';

type Props = { proveedor?: Proveedor; onCerrar: (guardado: Proveedor | null) => void };

const aDias = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t) : NaN);

export function FormularioProveedor({ proveedor, onCerrar }: Props) {
  const [nombre, setNombre] = useState(proveedor?.nombre ?? '');
  const [telefono, setTelefono] = useState(proveedor?.telefono ?? '');
  const [entrega, setEntrega] = useState(String(proveedor?.diasEntrega ?? 1));
  const [entrePedidos, setEntrePedidos] = useState(String(proveedor?.diasEntrePedidos ?? 7));
  const [error, setError] = useState('');

  async function guardar() {
    try {
      onCerrar(
        await window.api.proveedores.guardar({
          id: proveedor?.id,
          nombre,
          telefono,
          diasEntrega: aDias(entrega),
          diasEntrePedidos: aDias(entrePedidos),
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form
      className="angosto"
      onKeyDown={(e) => e.key === 'Escape' && onCerrar(null)}
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <h1>{proveedor ? 'Editar proveedor' : 'Proveedor nuevo'}</h1>
      <label>
        Nombre
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
      </label>
      <label>
        Teléfono (opcional)
        <input type="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
      </label>
      <label>
        Días que tarda en llegar un pedido
        <input inputMode="numeric" value={entrega} onChange={(e) => setEntrega(e.target.value)} />
      </label>
      <label>
        Cada cuántos días le compras
        <input inputMode="numeric" value={entrePedidos} onChange={(e) => setEntrePedidos(e.target.value)} />
        <small>Con estos días, Reportes te avisa cuándo pedir y cuánto.</small>
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="acciones">
        <button type="submit" className="principal">
          Guardar
        </button>
        <button type="button" onClick={() => onCerrar(null)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
