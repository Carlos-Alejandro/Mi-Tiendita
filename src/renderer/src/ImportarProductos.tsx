import { useState } from 'react';
import { formatoPesos } from '../../compartido/dinero';
import type { Importacion, RenglonConProblema, Revision } from '../../compartido/importacion';

const MAXIMO = 50;
const cuantos = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-MX')} ${n === 1 ? uno : varios}`;

export function ImportarProductos({ onCerrar }: { onCerrar: () => void }) {
  const [revision, setRevision] = useState<Revision>();
  const [resultado, setResultado] = useState<Importacion>();
  const [ocupado, setOcupado] = useState<'' | 'leyendo' | 'importando'>('');
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');

  async function hacer(estado: typeof ocupado, accion: () => Promise<void>) {
    setError('');
    setAviso('');
    setOcupado(estado);
    try {
      await accion();
    } catch (e) {
      setError((e as Error).message);
    }
    setOcupado('');
  }

  const guardarPlantilla = () =>
    hacer('', async () => {
      const archivo = await window.api.importacion.plantilla();
      if (archivo) setAviso(`Plantilla guardada: ${archivo}`);
    });
  const elegir = () =>
    hacer('leyendo', async () => {
      const r = await window.api.importacion.revisar();
      if (r) setRevision(r);
    });
  const importar = () =>
    hacer('importando', async () => {
      setResultado(await window.api.importacion.importar());
    });

  if (resultado) {
    return (
      <>
        <h1>{cuantos(resultado.importados, 'producto importado', 'productos importados')}</h1>
        <p>Si algo salió mal, en Respaldo puedes restaurar la copia que se guardó antes de importar:</p>
        <p className="ruta">{resultado.copia}</p>
        <div className="acciones">
          <button className="principal" onClick={onCerrar} autoFocus>
            Ver productos
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <h1>Importar desde Excel</h1>
      {!revision && (
        <>
          <ol className="pasos">
            <li>
              Guarda la plantilla y llénala en Excel, un producto por fila. Si ya tienes una lista, basta con que su primera
              fila tenga estos títulos.
            </li>
            <li>Elige el archivo. Primero verás qué se va a importar; todavía no se guarda nada.</li>
          </ol>
          <table>
            <thead>
              <tr>
                <th>Columna</th>
                <th>Qué poner</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Nombre, Costo con IVA, Precio con IVA</td>
                <td>Obligatorios. Costo y precio de 1 pieza o de 1 kilo.</td>
              </tr>
              <tr>
                <td>Código</td>
                <td>El código de barras. Si no trae, déjalo vacío y la app le crea uno.</td>
              </tr>
              <tr>
                <td>Se vende por</td>
                <td>Pieza o Kilo. Vacío cuenta como Pieza.</td>
              </tr>
              <tr>
                <td>Stock</td>
                <td>Cuánto tienes hoy. Vacío cuenta como 0.</td>
              </tr>
              <tr>
                <td>Marca, Categoría</td>
                <td>Opcionales.</td>
              </tr>
            </tbody>
          </table>
        </>
      )}

      {revision && (
        <>
          <p>{revision.archivo}</p>
          <dl className="resumen">
            <div>
              <dt>Se importan</dt>
              <dd>{revision.nuevos.toLocaleString('es-MX')}</dd>
            </div>
            <div>
              <dt>Con error</dt>
              <dd>{revision.errores.length.toLocaleString('es-MX')}</dd>
            </div>
            <div>
              <dt>Ya registrados</dt>
              <dd>{revision.yaRegistrados.toLocaleString('es-MX')}</dd>
            </div>
          </dl>
          {revision.yaRegistrados > 0 && <p>Los ya registrados se quedan como están: no cambian su precio ni su stock.</p>}
          {revision.sinStock > 0 && (
            <p>{cuantos(revision.sinStock, 'producto no trae stock y entrará', 'productos no traen stock y entrarán')} con 0.</p>
          )}
          {revision.cerosRecuperados > 0 && (
            <p>
              Excel quitó los ceros iniciales de {cuantos(revision.cerosRecuperados, 'código', 'códigos')}; la app los repuso.
            </p>
          )}

          {revision.muestra.length > 0 && (
            <>
              <h2>Así quedarán los primeros</h2>
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Código</th>
                    <th>Se vende por</th>
                    <th className="num">Costo</th>
                    <th className="num">Precio</th>
                    <th className="num">Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {revision.muestra.map((m, i) => (
                    <tr key={i}>
                      <td>{m.nombre}</td>
                      <td>{m.codigo ?? 'Lo crea la app'}</td>
                      <td>{m.unidad}</td>
                      <td className="num">{formatoPesos(m.costo)}</td>
                      <td className="num">{formatoPesos(m.precioVenta)}</td>
                      <td className="num">{m.stock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          <Problemas
            titulo="Con error: no se importan"
            nota="Corrígelos en el Excel y vuelve a elegirlo, ahora o después de importar. Los que ya estén registrados no se duplican."
            lista={revision.errores}
          />
          <Problemas titulo="Se importan, pero revísalos" lista={revision.avisos} />
        </>
      )}

      {error && <p role="alert">{error}</p>}
      {aviso && <p role="status">{aviso}</p>}
      {ocupado && <p role="status">{ocupado === 'leyendo' ? 'Revisando el archivo…' : 'Importando… no cierres la app.'}</p>}
      <div className="acciones fijas">
        {!!revision?.nuevos && (
          <button className="principal" disabled={!!ocupado} onClick={() => void importar()}>
            Importar {cuantos(revision.nuevos, 'producto', 'productos')}
          </button>
        )}
        <button className={revision?.nuevos ? undefined : 'principal'} disabled={!!ocupado} onClick={() => void elegir()}>
          {revision ? 'Elegir otra vez' : 'Elegir archivo'}
        </button>
        {!revision && (
          <button disabled={!!ocupado} onClick={() => void guardarPlantilla()}>
            Guardar plantilla
          </button>
        )}
        <button disabled={!!ocupado} onClick={onCerrar}>
          Volver a Productos
        </button>
      </div>
    </>
  );
}

function Problemas({ titulo, nota, lista }: { titulo: string; nota?: string; lista: RenglonConProblema[] }) {
  if (!lista.length) return null;
  return (
    <>
      <h2>{titulo}</h2>
      {nota && <p>{nota}</p>}
      <table>
        <thead>
          <tr>
            <th className="num">Fila</th>
            <th>Producto</th>
            <th>Qué pasa</th>
          </tr>
        </thead>
        <tbody>
          {lista.slice(0, MAXIMO).map((r) => (
            <tr key={r.fila}>
              <td className="num">{r.fila}</td>
              <td>{r.nombre || 'Sin nombre'}</td>
              <td>{r.mensaje}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {lista.length > MAXIMO && (
        <p>
          Se muestran los primeros {MAXIMO} de {lista.length.toLocaleString('es-MX')}.
        </p>
      )}
    </>
  );
}
