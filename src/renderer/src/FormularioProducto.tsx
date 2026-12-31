import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Proveedor } from '../../compartido/compras';
import { aCentavos, aTextoPesos, formatoPesos } from '../../compartido/dinero';
import { UNIDADES, unidadDe, type Producto, type Unidad } from '../../compartido/producto';

type Renglon = { clave: number; id?: number; codigo: string; nombre: string; factor: string; precio: string };

type Props = {
  producto?: Producto;
  codigoInicial?: string;
  /** El stock lo suma la compra; pedirlo también aquí lo contaría dos veces */
  enCompra?: boolean;
  /** Recibe el producto guardado, o null si se canceló */
  onCerrar: (guardado: Producto | null) => void;
};

const FORMAS: Record<Unidad, { nombre: string; otra: string; ejemplo: string }> = {
  pieza: { nombre: 'Pieza', otra: 'Caja', ejemplo: 'por caja o paquete, con otro código y otro precio' },
  kilo: { nombre: 'Kilo', otra: 'Pieza', ejemplo: 'por pieza sin pesarla' },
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
  // La forma que mide el stock: vender 1 descuenta 1. Se fija al abrir para que no salte al editar
  const [claveBase] = useState(() => renglones.find((r) => r.factor === '1')?.clave);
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

  const base = renglones.find((r) => r.clave === claveBase);
  const otras = renglones.filter((r) => r !== base);
  const tipo = base ? unidadDe(base.nombre) : 'pieza';
  const { uno: unidad, varios: unidades } = UNIDADES[tipo];
  const cuantos = tipo === 'pieza' ? 'cuántas' : 'cuántos';

  /** Lo que deja vender uno, en cuanto hay costo y precio */
  function ganancia(r: Renglon) {
    const c = aCentavos(costo, 4);
    const p = aCentavos(r.precio);
    const f = aNumero(r.factor);
    if (!c || p === null || !(f > 0)) return null;
    const g = Math.round(p - c * f);
    return g > 0 ? (
      <small className="gana">Ganas {formatoPesos(g)}.</small>
    ) : (
      <small className="descuadre">{g === 0 ? 'No ganas nada con este precio.' : `Pierdes ${formatoPesos(-g)}.`}</small>
    );
  }

  const campoCodigo = (r: Renglon) => (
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
          No trae código
        </button>
      )}
    </div>
  );

  return (
    <form
      className="producto"
      onKeyDown={alPresionar}
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <h1>{producto ? 'Editar producto' : 'Producto nuevo'}</h1>

      <label>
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
      {base && campoCodigo(base)}

      {base && (
        <div>
          <span className="etiqueta" id="como-se-vende">
            ¿Cómo lo vendes?
          </span>
          <div role="group" aria-labelledby="como-se-vende" className="opciones">
            {(Object.keys(FORMAS) as Unidad[]).map((u) => (
              <button
                key={u}
                type="button"
                aria-pressed={u === tipo}
                onClick={() => u !== tipo && cambiar(base.clave, { nombre: FORMAS[u].nombre })}
              >
                Por {u}
              </button>
            ))}
          </div>
          <small>
            {tipo === 'kilo'
              ? 'En la caja escribes el peso en kilos o en gramos.'
              : 'Se cuenta entero. También las botellas y bolsas cerradas; pon su tamaño en el nombre.'}
          </small>
        </div>
      )}

      <div className="campos">
        <label>
          Costo de 1 {unidad}, con IVA ($)
          <input inputMode="decimal" value={costo} onChange={(e) => setCosto(e.target.value)} />
          <small>Lo que tú pagas.</small>
        </label>
        {base && (
          <label>
            Precio de 1 {unidad}, con IVA ($)
            <input inputMode="decimal" value={base.precio} onChange={(e) => cambiar(base.clave, { precio: e.target.value })} />
            {ganancia(base) ?? <small>Lo que cobras.</small>}
          </label>
        )}
        {!producto && !enCompra && (
          <label>
            Stock: {cuantos} {unidades} tienes hoy
            <input inputMode="decimal" value={stock} onChange={(e) => setStock(e.target.value)} />
            <small>Cuenta lo que hay en la tienda. Si no hay, escribe 0.</small>
          </label>
        )}
      </div>
      {producto && (
        <p>
          Stock: <strong>{Number(producto.stock.toFixed(3))}</strong>. Para corregirlo usa Ajustar stock en la lista.
        </p>
      )}
      {enCompra && <p>El stock se suma al registrar la compra.</p>}

      <h2>¿También lo vendes de otra forma?</h2>
      <p>
        Por ejemplo, {FORMAS[tipo].ejemplo}. Usa el mismo stock.
      </p>
      {otras.map((r) => {
        const nombreForma = r.nombre.trim().toLowerCase() || 'unidad';
        const factor = aNumero(r.factor);
        return (
          <fieldset key={r.clave}>
            <legend>{r.nombre || 'Otra forma'}</legend>
            {campoCodigo(r)}
            <label>
              Cómo se llama
              <input value={r.nombre} onChange={(e) => cambiar(r.clave, { nombre: e.target.value })} />
            </label>
            <label>
              ¿{cuantos === 'cuántas' ? 'Cuántas' : 'Cuántos'} {unidades} {tipo === 'kilo' ? 'pesa' : 'trae'} 1 {nombreForma}?
              <input inputMode="decimal" value={r.factor} onChange={(e) => cambiar(r.clave, { factor: e.target.value })} />
              {factor > 0 && (
                <small>
                  Al vender 1, el stock baja {factor} {factor === 1 ? unidad : unidades}.
                </small>
              )}
            </label>
            <label>
              Precio de 1 {nombreForma}, con IVA ($)
              <input inputMode="decimal" value={r.precio} onChange={(e) => cambiar(r.clave, { precio: e.target.value })} />
              {ganancia(r)}
            </label>
            {r.id === undefined && (
              <button type="button" className="discreto" onClick={() => setRenglones((rs) => rs.filter((x) => x.clave !== r.clave))}>
                Quitar
              </button>
            )}
          </fieldset>
        );
      })}
      <button
        type="button"
        onClick={() =>
          setRenglones((rs) => [
            ...rs,
            { clave: siguiente.current--, codigo: '', nombre: FORMAS[tipo].otra, factor: '', precio: '' },
          ])
        }
      >
        Agregar otra forma de venta
      </button>

      <h2>Datos opcionales</h2>
      <div className="campos">
        <label>
          Marca
          <input value={marca} onChange={(e) => setMarca(e.target.value)} />
        </label>
        <label>
          Categoría
          <input value={categoria} placeholder="Por ejemplo: bebidas" onChange={(e) => setCategoria(e.target.value)} />
        </label>
        {proveedores.length > 0 && !enCompra && (
          <label>
            Proveedor
            <select value={proveedorId ?? ''} onChange={(e) => setProveedorId(Number(e.target.value) || null)}>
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
