import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { Compra, Proveedor } from '../../compartido/compras';
import { aCentavos, formatoPesos } from '../../compartido/dinero';
import { CampoEscaner } from './CampoEscaner';
import { CampoNumero } from './CampoNumero';
import { agregarACompra, compraVacia, type CompraAbierta, type RenglonCompra } from './compra';
import { fechaLocal } from '../../compartido/fecha';
import { FormularioProducto } from './FormularioProducto';
import { FormularioProveedor } from './FormularioProveedor';

type Props = { compra: CompraAbierta; setCompra: Dispatch<SetStateAction<CompraAbierta>> };

const aCantidad = (t: string) => (/^(\d+(\.\d{1,3})?|\.\d{1,3})$/.test(t.trim()) ? Number(t) : null);
const importe = (r: RenglonCompra) => Math.round((aCantidad(r.cantidad) ?? 0) * (aCentavos(r.costo, 4) ?? 0));

export function Compras({ compra, setCompra }: Props) {
  const escaner = useRef<HTMLInputElement>(null);
  const enviando = useRef(false);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [recientes, setRecientes] = useState<Compra[]>([]);
  const [codigoNuevo, setCodigoNuevo] = useState<string>();
  const [editando, setEditando] = useState<Proveedor | 'nuevo'>();
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const { renglones, proveedorId } = compra;
  const total = renglones.reduce((s, r) => s + importe(r), 0);
  const elegido = proveedores.find((p) => p.id === proveedorId);
  const enfocar = () => escaner.current?.focus();

  const cargar = useCallback(async () => {
    try {
      const [ps, cs] = await Promise.all([window.api.proveedores.listar(), window.api.compras.recientes()]);
      setProveedores(ps);
      setRecientes(cs);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => void cargar(), [cargar]);

  const cambiar = (codigo: string, cambio: Partial<RenglonCompra>) => {
    setError('');
    setCompra((c) => ({ ...c, renglones: c.renglones.map((r) => (r.codigo === codigo ? { ...r, ...cambio } : r)) }));
  };

  async function escanear(codigo: string) {
    setAviso('');
    setError('');
    enfocar();
    try {
      const h = await window.api.productos.buscar(codigo);
      if (!h) return setCodigoNuevo(codigo);
      setCompra((c) => agregarACompra(c, h.producto, h.presentacionId));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function registrar() {
    if (enviando.current) return;
    setError('');
    const datos = [];
    for (const r of renglones) {
      const cantidad = aCantidad(r.cantidad);
      const costo = aCentavos(r.costo, 4);
      if (!cantidad) return setError(`Escribe cuántas llegaron de "${r.nombre}"`);
      if (costo === null) return setError(`Escribe en pesos cuánto costó "${r.nombre}"`);
      datos.push({ codigo: r.codigo, cantidad, costo });
    }
    // Con un ref y no solo con el botón: un doble clic no debe sumar el stock dos veces
    enviando.current = true;
    setOcupado(true);
    try {
      await window.api.compras.registrar({ proveedorId: elegido?.id ?? null, renglones: datos });
      setAviso(`Compra de ${formatoPesos(total)} registrada. El stock ya subió.`);
      setCompra(compraVacia());
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    }
    enviando.current = false;
    setOcupado(false);
    enfocar();
  }

  if (editando) {
    return (
      <FormularioProveedor
        proveedor={editando === 'nuevo' ? undefined : editando}
        onCerrar={(guardado) => {
          setEditando(undefined);
          if (!guardado) return;
          setCompra((c) => ({ ...c, proveedorId: guardado.id }));
          void cargar();
        }}
      />
    );
  }

  if (codigoNuevo) {
    return (
      <FormularioProducto
        codigoInicial={codigoNuevo}
        enCompra
        onCerrar={(guardado) => {
          const p = guardado?.presentaciones.find((x) => x.codigo === codigoNuevo);
          if (guardado && p) setCompra((c) => agregarACompra(c, guardado, p.id));
          setCodigoNuevo(undefined);
        }}
      />
    );
  }

  return (
    <>
      <h1>Compras</h1>
      <div className="barra proveedor">
        <label>
          Proveedor (opcional)
          <select
            value={elegido?.id ?? ''}
            onChange={(e) => setCompra((c) => ({ ...c, proveedorId: Number(e.target.value) || null }))}
          >
            <option value="">Sin proveedor</option>
            {proveedores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        {elegido && <button onClick={() => setEditando(elegido)}>Editar proveedor</button>}
        <button onClick={() => setEditando('nuevo')}>Agregar proveedor</button>
      </div>

      <CampoEscaner ref={escaner} onCodigo={(c) => void escanear(c)} />
      {error && <p role="alert">{error}</p>}
      {aviso && (
        <p role="status" className="resultado">
          {aviso}
        </p>
      )}

      {renglones.length === 0 ? (
        <p>Escanea lo que llegó para registrar la compra.</p>
      ) : (
        <>
          <table className="compra">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Cantidad</th>
                <th>Costo de cada uno, con IVA ($)</th>
                <th className="num">Importe</th>
                <th>
                  <span className="oculto">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {renglones.map((r) => (
                <tr key={r.codigo}>
                  <td>
                    {r.nombre}
                    <small>
                      {r.presentacion}, se vende en {formatoPesos(r.precioVenta)}
                    </small>
                    {(aCentavos(r.costo, 4) ?? 0) >= r.precioVenta && (
                      <small className="descuadre">Con este costo no deja ganancia</small>
                    )}
                  </td>
                  <td>
                    <CampoNumero
                      etiqueta={`Cantidad de ${r.nombre}, ${r.presentacion}`}
                      valor={r.cantidad}
                      onCambio={(cantidad) => cambiar(r.codigo, { cantidad })}
                      onCodigo={(c) => void escanear(c)}
                      onEnter={enfocar}
                    />
                  </td>
                  <td>
                    <CampoNumero
                      etiqueta={`Costo de ${r.nombre}, ${r.presentacion}`}
                      valor={r.costo}
                      onCambio={(costo) => cambiar(r.codigo, { costo })}
                      onCodigo={(c) => void escanear(c)}
                      onEnter={enfocar}
                    />
                  </td>
                  <td className="num">{formatoPesos(importe(r))}</td>
                  <td>
                    <button
                      aria-label={`Quitar ${r.nombre}, ${r.presentacion}`}
                      onClick={() => {
                        setCompra((c) => ({ ...c, renglones: c.renglones.filter((x) => x.codigo !== r.codigo) }));
                        enfocar();
                      }}
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="cierre">
            <p className="total">
              Total <strong>{formatoPesos(total)}</strong>
            </p>
            <small>Compáralo con la nota del proveedor antes de registrar.</small>
            <button className="principal" disabled={ocupado} onClick={() => void registrar()}>
              Registrar compra
            </button>
          </div>
        </>
      )}

      {recientes.length > 0 && (
        <>
          <h2>Compras recientes</h2>
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Proveedor</th>
                <th>Entró al stock</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {recientes.map((c) => (
                <tr key={c.id}>
                  <td>{fechaLocal(c.creadaEn)}</td>
                  <td>{c.proveedor ?? 'Sin proveedor'}</td>
                  <td>
                    {c.articulos.map((a, i) => (
                      <div key={i}>
                        {a.cantidad} × {a.nombre} a {formatoPesos(a.costo)}
                      </div>
                    ))}
                  </td>
                  <td className="num">{formatoPesos(c.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
