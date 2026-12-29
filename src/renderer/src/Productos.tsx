import { useCallback, useEffect, useState } from 'react';
import { formatoPesos } from '../../compartido/dinero';
import { pareceCodigo } from '../../compartido/codigo';
import type { Producto } from '../../compartido/producto';
import { AjusteStock } from './AjusteStock';
import { CampoEscaner } from './CampoEscaner';
import { FormularioProducto } from './FormularioProducto';

type Edicion = { producto?: Producto; codigo?: string };

const sinAcentos = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function Productos() {
  const [productos, setProductos] = useState<Producto[]>();
  const [edicion, setEdicion] = useState<Edicion>();
  const [ajustando, setAjustando] = useState<Producto>();
  const [filtro, setFiltro] = useState('');
  const [error, setError] = useState('');

  const cargar = useCallback(
    () => window.api.productos.listar().then(setProductos, (e: Error) => setError(e.message)),
    [],
  );
  useEffect(() => void cargar(), [cargar]);

  async function abrirCodigo(codigo: string) {
    setError('');
    try {
      const hallado = await window.api.productos.buscar(codigo);
      setEdicion(hallado ? { producto: hallado.producto } : { codigo });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (edicion) {
    return (
      <FormularioProducto
        producto={edicion.producto}
        codigoInicial={edicion.codigo}
        onCerrar={(guardado) => {
          setEdicion(undefined);
          if (guardado) void cargar();
        }}
      />
    );
  }

  if (ajustando) {
    return (
      <AjusteStock
        producto={ajustando}
        onCerrar={() => {
          setAjustando(undefined);
          void cargar();
        }}
      />
    );
  }

  const buscado = sinAcentos(filtro.trim());
  const visibles = productos?.filter((p) =>
    sinAcentos([p.nombre, p.marca, p.categoria].join(' ')).includes(buscado),
  );

  return (
    <>
      <h1>Productos</h1>
      <div className="barra">
        <CampoEscaner onCodigo={(c) => void abrirCodigo(c)} />
        <button onClick={() => setEdicion({})}>Agregar sin código</button>
      </div>
      {error && <p role="alert">{error}</p>}

      {productos?.length === 0 && <p>Aún no hay productos. Escanea el primero para registrarlo.</p>}
      {!!productos?.length && (
        <>
          <input
            type="search"
            aria-label="Filtrar la lista"
            placeholder="Filtrar por nombre, marca o categoría"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            onKeyDown={(e) => {
              // Si se escanea con el foco aquí, se trata como escaneo
              if (e.key !== 'Enter' || !pareceCodigo(filtro)) return;
              setFiltro('');
              void abrirCodigo(filtro);
            }}
          />
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                <th>Categoría</th>
                <th className="num">Stock</th>
                <th className="num">Costo</th>
                <th>Precio de venta</th>
                <th>
                  <span className="oculto">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibles?.map((p) => (
                <tr key={p.id} className={p.activo ? undefined : 'inactivo'}>
                  <td>
                    <button className="enlace" onClick={() => setEdicion({ producto: p })}>
                      {p.nombre}
                    </button>
                    {p.marca && <small>{p.marca}</small>}
                    {!p.activo && <small>Desactivado</small>}
                  </td>
                  <td>{p.categoria}</td>
                  <td className="num">
                    {Number(p.stock.toFixed(3))}
                    {p.stock < 0 && <small className="descuadre">Revisa el conteo</small>}
                  </td>
                  <td className="num">{formatoPesos(p.costo)}</td>
                  <td>
                    {p.presentaciones.map((pr) => (
                      <div key={pr.id}>
                        {pr.nombre}: {formatoPesos(pr.precioVenta)}
                      </div>
                    ))}
                  </td>
                  <td>
                    <button aria-label={`Ajustar stock de ${p.nombre}`} onClick={() => setAjustando(p)}>
                      Ajustar stock
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visibles?.length === 0 && <p>Ningún producto coincide con el filtro.</p>}
        </>
      )}
    </>
  );
}
