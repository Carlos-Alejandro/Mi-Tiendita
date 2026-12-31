import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatoPesos } from '../../compartido/dinero';
import { unidadDe, unidadStock, type Producto } from '../../compartido/producto';
import { sinAcentos } from '../../compartido/texto';
import { AjusteStock } from './AjusteStock';
import { CampoEscaner } from './CampoEscaner';
import { FormularioProducto } from './FormularioProducto';
import { ImportarProductos } from './ImportarProductos';

/** Con miles de productos, dibujar toda la lista traba cada tecla */
const MAXIMO = 100;

/** Lo que se pesa lleva kg; las piezas van sin unidad */
const existencia = ({ stock, presentaciones }: Producto) =>
  `${Number(stock.toFixed(3))}${unidadStock(presentaciones) === 'kilo' ? ' kg' : ''}`;

type Edicion = { producto?: Producto; codigo?: string };

export function Productos() {
  const [productos, setProductos] = useState<Producto[]>();
  const [edicion, setEdicion] = useState<Edicion>();
  const [ajustando, setAjustando] = useState<Producto>();
  const [importando, setImportando] = useState(false);
  const [filtro, setFiltro] = useState('');
  const [error, setError] = useState('');

  const cargar = useCallback(
    () => window.api.productos.listar().then(setProductos, (e: Error) => setError(e.message)),
    [],
  );
  useEffect(() => void cargar(), [cargar]);

  const textos = useMemo(
    () =>
      productos?.map((p) =>
        sinAcentos([p.nombre, p.marca, p.categoria, ...p.presentaciones.map((pr) => pr.codigo)].join(' ')),
      ),
    [productos],
  );
  const palabras = sinAcentos(filtro.trim()).split(/\s+/);
  const visibles = productos?.filter((_, i) => palabras.every((p) => textos![i]!.includes(p)));

  /** Enter en el buscador: abre lo escaneado, o lo registra si es nuevo */
  function abrir(codigo: string) {
    // Sin la lista no se sabe si ya existe
    if (!productos) return false;
    const hallado = productos.find((p) => p.presentaciones.some((pr) => pr.codigo === codigo));
    const [unico, otro] = visibles ?? [];
    const producto = hallado ?? (/\p{L}/u.test(codigo) && !otro ? unico : undefined);
    if (producto) setEdicion({ producto });
    // Con letras y sin números es un nombre: se queda escrito para corregirlo
    else if (visibles?.length || !/\d/.test(codigo)) return false;
    else setEdicion({ codigo });
    setFiltro('');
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

  if (importando) {
    return (
      <ImportarProductos
        onCerrar={() => {
          setImportando(false);
          void cargar();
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

  return (
    <>
      <div className="encabezado">
        <h1>Productos</h1>
        <div className="acciones-fila">
          <button onClick={() => setImportando(true)}>Importar desde Excel</button>
          <button className="principal" onClick={() => setEdicion({})}>
            Agregar producto
          </button>
        </div>
      </div>
      <CampoEscaner
        indicacion="Escanea para abrir o registrar, o busca por nombre"
        onCodigo={abrir}
        onTexto={setFiltro}
      />
      {error && <p role="alert">{error}</p>}

      {productos?.length === 0 && (
        <div className="vacio">
          <p>Aún no hay productos. Escanea el primero para registrarlo.</p>
          <p>Si no trae código de barras, como el pan o la verdura, usa Agregar producto.</p>
        </div>
      )}
      {!!productos?.length && (
        <>
          <table className="catalogo">
            <thead>
              <tr>
                <th>Producto</th>
                <th className="num">Stock</th>
                <th className="num">Costo</th>
                <th className="num">Precio de venta</th>
                <th>
                  <span className="oculto">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibles?.slice(0, MAXIMO).map((p) => (
                <tr key={p.id} className={p.activo ? undefined : 'inactivo'}>
                  <td>
                    <button className="enlace" onClick={() => setEdicion({ producto: p })}>
                      {p.nombre}
                    </button>
                    {(p.marca || p.categoria) && <small>{[p.marca, p.categoria].filter(Boolean).join(', ')}</small>}
                    {!p.activo && <small>Desactivado</small>}
                    {p.stock < 0 && <small className="descuadre">Vendiste más de lo registrado: cuéntalo</small>}
                  </td>
                  <td className={p.stock < 0 ? 'num descuadre' : 'num'}>{existencia(p)}</td>
                  <td className="num costo">{formatoPesos(p.costo)}</td>
                  <td className="num">
                    {p.presentaciones.map((pr) => (
                      <div key={pr.id}>
                        {/* Un solo precio por pieza es lo normal y no necesita aclararse */}
                        {(p.presentaciones.length > 1 || unidadDe(pr.nombre) === 'kilo') && <span>{pr.nombre}</span>}{' '}
                        <strong>{formatoPesos(pr.precioVenta)}</strong>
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
          {visibles && visibles.length > MAXIMO && (
            <p>
              Se muestran {MAXIMO} de {visibles.length.toLocaleString('es-MX')}. Escribe el nombre o escanea para encontrar uno.
            </p>
          )}
          {visibles?.length === 0 && <p>Ningún producto coincide. Si es nuevo, escanéalo o usa Agregar producto.</p>}
        </>
      )}
    </>
  );
}
