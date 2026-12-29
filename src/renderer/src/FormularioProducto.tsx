import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Proveedor } from '../../compartido/compras';
import { aCentavos, aTextoPesos } from '../../compartido/dinero';
import type { Producto } from '../../compartido/producto';

type Renglon = { clave: number; id?: number; codigo: string; nombre: string; factor: string; precio: string };

type Props = {
  producto?: Producto;
  codigoInicial?: string;
  /** El stock lo suma la compra; pedirlo también aquí lo contaría dos veces */
  enCompra?: boolean;
  /** Recibe el producto guardado, o null si se canceló */
  onCerrar: (guardado: Producto | null) => void;
};

const aNumero = (t: string) => (/^\d+(\.\d+)?$/.test(t.trim()) ? Number(t) : NaN);

export function FormularioProducto({ producto, codigoInicial, enCompra, onCerrar }: Props) {
  const [nombre, setNombre] = useState(producto?.nombre ?? '');
  const [marca, setMarca] = useState(producto?.marca ?? '');
  const [categoria, setCategoria] = useState(producto?.categoria ?? '');
  const [proveedorId, setProveedorId] = useState(producto?.proveedorId ?? null);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [costo, setCosto] = useState(producto ? aTextoPesos(producto.costo, 4) : '');
  const [stock, setStock] = useState('');
  const [activo, setActivo] = useState(producto?.activo ?? true);
  const [renglones, setRenglones] = useState<Renglon[]>(
    () =>
      producto?.presentaciones.map((p) => ({
        clave: p.id,
        id: p.id,
        codigo: p.codigo,
        nombre: p.nombre,
        factor: String(p.factor),
        precio: aTextoPesos(p.precioVenta),
      })) ?? [{ clave: 0, codigo: codigoInicial ?? '', nombre: 'Pieza', factor: '1', precio: '' }],
  );
  const [sugerencia, setSugerencia] = useState<'buscando' | 'hallada' | 'nada'>();
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const siguiente = useRef(-1);

  useEffect(() => {
    if (!codigoInicial) return;
    let vigente = true;
    setSugerencia('buscando');
    window.api.productos.sugerir(codigoInicial).then(
      (s) => {
        if (!vigente) return;
        setSugerencia(s ? 'hallada' : 'nada');
        // Lo que ya se escribió a mano manda sobre la sugerencia
        if (s) setNombre((n) => n || s.nombre);
        if (s?.marca) setMarca((m) => m || s.marca!);
      },
      () => vigente && setSugerencia('nada'),
    );
    return () => {
      vigente = false;
    };
  }, [codigoInicial]);

  useEffect(() => {
    window.api.proveedores.listar().then(setProveedores, (e: Error) => setError(e.message));
  }, []);

  const cambiar = (clave: number, cambio: Partial<Renglon>) =>
    setRenglones((rs) => rs.map((r) => (r.clave === clave ? { ...r, ...cambio } : r)));

  async function generarCodigo(clave: number) {
    try {
      cambiar(clave, { codigo: await window.api.productos.codigoInterno(renglones.map((r) => r.codigo)) });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function guardar() {
    setError('');
    const costoCentavos = aCentavos(costo, 4);
    if (costoCentavos === null) return setError('Escribe el costo en pesos, por ejemplo 14.50');
    const precios = renglones.map((r) => aCentavos(r.precio));
    if (precios.includes(null)) return setError('Escribe el precio de venta en pesos, por ejemplo 19.00');
    const stockInicial = producto || enCompra ? 0 : aNumero(stock);
    if (Number.isNaN(stockInicial)) return setError('Escribe cuánto hay en existencia; si no hay, pon 0');

    setGuardando(true);
    try {
      const guardado = await window.api.productos.guardar({
        id: producto?.id,
        nombre,
        marca,
        categoria,
        proveedorId,
        costo: costoCentavos,
        stockInicial,
        activo,
        presentaciones: renglones.map((r, i) => ({
          id: r.id,
          codigo: r.codigo,
          nombre: r.nombre,
          factor: aNumero(r.factor),
          precioVenta: precios[i]!,
        })),
      });
      onCerrar(guardado);
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  }

  // El lector termina con Enter: aquí solo avanza de campo, para no guardar a medias
  function alPresionar(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key === 'Escape') return onCerrar(null);
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    const campos = [...e.currentTarget.querySelectorAll<HTMLElement>('input, button[type=submit]')];
    campos[campos.indexOf(e.target) + 1]?.focus();
  }

  return (
    <form
      onKeyDown={alPresionar}
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <h1>{producto ? 'Editar producto' : 'Producto nuevo'}</h1>

      <div className="campos">
        <label className="ancho">
          Nombre
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
          {sugerencia && (
            <small role="status">
              {sugerencia === 'buscando' && 'Buscando el nombre en internet…'}
              {sugerencia === 'hallada' && 'Encontrado en internet; revisa que coincida con el empaque.'}
              {sugerencia === 'nada' && 'No se encontró en internet; escríbelo como dice el empaque.'}
            </small>
          )}
        </label>
        <label>
          Marca (opcional)
          <input value={marca} onChange={(e) => setMarca(e.target.value)} />
        </label>
        <label>
          Categoría (opcional)
          <input value={categoria} onChange={(e) => setCategoria(e.target.value)} />
        </label>
        <label>
          Costo por pieza o kilo, con IVA ($)
          <input inputMode="decimal" value={costo} onChange={(e) => setCosto(e.target.value)} />
        </label>
        {producto && (
          <p className="dato">
            Stock actual <strong>{Number(producto.stock.toFixed(3))}</strong>
          </p>
        )}
        {enCompra && <p className="dato">El stock se suma al registrar la compra.</p>}
        {!producto && !enCompra && (
          <label>
            Stock inicial, en piezas o kilos
            <input inputMode="decimal" value={stock} onChange={(e) => setStock(e.target.value)} />
          </label>
        )}
        {proveedores.length > 0 && !enCompra && (
          <label>
            Proveedor (opcional)
            <select
              value={proveedorId ?? ''}
              onChange={(e) => setProveedorId(Number(e.target.value) || null)}
            >
              <option value="">Sin proveedor</option>
              {proveedores.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <h2>Códigos y precios</h2>
      {renglones.map((r) => (
        <fieldset key={r.clave}>
          <legend>{r.nombre || 'Presentación'}</legend>
          <div className="codigo">
            <label>
              Código de barras
              <input
                value={r.codigo}
                autoComplete="off"
                autoFocus={r.clave < 0}
                onChange={(e) => cambiar(r.clave, { codigo: e.target.value })}
              />
            </label>
            {!r.codigo && (
              <button type="button" onClick={() => void generarCodigo(r.clave)}>
                Generar código interno
              </button>
            )}
          </div>
          <label>
            Se vende por
            <input value={r.nombre} onChange={(e) => cambiar(r.clave, { nombre: e.target.value })} />
          </label>
          <label>
            Al vender 1 {r.nombre.trim().toLowerCase() || 'presentación'}, el stock baja
            <input inputMode="decimal" value={r.factor} onChange={(e) => cambiar(r.clave, { factor: e.target.value })} />
          </label>
          <label>
            Precio de venta, con IVA ($)
            <input inputMode="decimal" value={r.precio} onChange={(e) => cambiar(r.clave, { precio: e.target.value })} />
          </label>
          {r.id === undefined && renglones.length > 1 && (
            <button type="button" onClick={() => setRenglones((rs) => rs.filter((x) => x.clave !== r.clave))}>
              Quitar
            </button>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        onClick={() =>
          setRenglones((rs) => [
            ...rs,
            { clave: siguiente.current--, codigo: '', nombre: 'Caja', factor: '', precio: '' },
          ])
        }
      >
        Agregar otra presentación
      </button>

      {producto && (
        <label className="casilla">
          <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
          Disponible para vender
        </label>
      )}

      {error && <p role="alert">{error}</p>}
      <div className="acciones">
        <button type="submit" className="principal" disabled={guardando}>
          Guardar
        </button>
        <button type="button" onClick={() => onCerrar(null)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
