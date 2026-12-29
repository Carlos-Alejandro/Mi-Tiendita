import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { importe, METODOS, type Metodo } from '../../compartido/caja';
import { normalizar, pareceCodigo } from '../../compartido/codigo';
import { aCentavos, formatoPesos } from '../../compartido/dinero';
import type { Producto } from '../../compartido/producto';
import type { Sesion } from '../../compartido/usuario';
import { CampoEscaner } from './CampoEscaner';
import { FormularioProducto } from './FormularioProducto';
import { agregar, ticketVacio, type RenglonTicket, type TicketAbierto } from './ticket';

const NOMBRES: Record<Metodo, string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' };

type Props = {
  sesion: Sesion;
  ticket: TicketAbierto;
  setTicket: Dispatch<SetStateAction<TicketAbierto>>;
  onCerrarTurno: () => void;
};

export function Cobro({ sesion, ticket, setTicket, onCerrarTurno }: Props) {
  const escaner = useRef<HTMLInputElement>(null);
  const [metodo, setMetodo] = useState<Metodo>('efectivo');
  const [recibido, setRecibido] = useState('');
  const [codigoNuevo, setCodigoNuevo] = useState<string>();
  const [coincidencias, setCoincidencias] = useState<Producto[]>([]);
  const ultimaBusqueda = useRef(0);
  // Lo elegido por nombre suele ir por peso: el cursor pasa a su cantidad
  const [porPesar, setPorPesar] = useState<string>();
  const [aviso, setAviso] = useState('');
  /** La última venta, mientras se ve su aviso */
  const [cobrada, setCobrada] = useState<{ ventaId: string; recibido?: number }>();
  const [imprimiendo, setImprimiendo] = useState(false);
  const [error, setError] = useState('');
  const [cobrando, setCobrando] = useState(false);

  const enfocar = () => escaner.current?.focus();
  const { renglones } = ticket;
  const total = renglones.reduce((s, r) => s + importe(r.precioVenta, r.cantidad), 0);
  const recibidoCentavos = aCentavos(recibido);
  const cambio = metodo === 'efectivo' && recibidoCentavos !== null ? recibidoCentavos - total : null;

  // Al volver de otra pantalla, un precio o un nombre pudo cambiar
  async function actualizarPrecios() {
    const nuevos = await Promise.all(
      renglones.map(async (r): Promise<RenglonTicket> => {
        const h = await window.api.productos.buscar(r.codigo);
        const p = h?.producto.presentaciones.find((x) => x.id === h.presentacionId);
        return h && p ? { ...r, nombre: h.producto.nombre, presentacion: p.nombre, precioVenta: p.precioVenta } : r;
      }),
    );
    // La cantidad se conserva: pudo cambiar mientras se consultaban los precios
    setTicket((t) => ({
      ...t,
      renglones: t.renglones.map((r) => ({
        ...r,
        ...nuevos.find((n) => n.codigo === r.codigo),
        cantidad: r.cantidad,
      })),
    }));
  }
  const alMontar = useRef(actualizarPrecios);
  useEffect(() => void alMontar.current().catch((e: Error) => setError(e.message)), []);

  async function buscarNombre(texto: string): Promise<Producto[]> {
    const turno = ++ultimaBusqueda.current;
    // Los códigos son números: solo se busca por nombre cuando hay letras
    const lista = /\p{L}{2}/u.test(texto) ? await window.api.productos.porNombre(texto) : [];
    // Si ya se escribió algo más, esta respuesta llegó tarde
    if (turno === ultimaBusqueda.current) setCoincidencias(lista);
    return lista;
  }

  function elegir(producto: Producto, presentacionId: number) {
    const { codigo } = producto.presentaciones.find((p) => p.id === presentacionId)!;
    setCoincidencias([]);
    setAviso('');
    setError('');
    escaner.current!.value = '';
    if (!renglones.some((r) => r.codigo === codigo)) setTicket((t) => agregar(t, producto, presentacionId));
    setPorPesar(codigo);
  }

  async function escanear(codigo: string) {
    setAviso('');
    setError('');
    enfocar();
    try {
      const h = await window.api.productos.buscar(codigo);
      if (!h) {
        const lista = await buscarNombre(codigo);
        const [unico] = lista;
        if (unico && lista.length === 1 && unico.presentaciones.length === 1) {
          return elegir(unico, unico.presentaciones[0]!.id);
        }
        if (lista.length) return;
        if (!/\d/.test(codigo)) return setError(`Ningún producto coincide con "${codigo}"`);
        if (sesion.rol !== 'dueno') return setError(`El código ${codigo} no está registrado; pídele al dueño que lo agregue`);
        return setCodigoNuevo(codigo);
      }
      void buscarNombre('');
      if (!h.producto.activo) return setError(`"${h.producto.nombre}" está desactivado; el dueño puede activarlo en Productos.`);
      setTicket((t) => agregar(t, h.producto, h.presentacionId));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const cambiarCantidad = (codigo: string, cantidad: number) => {
    setPorPesar(undefined);
    setTicket((t) => ({
      ...t,
      renglones: t.renglones.flatMap((r) => (r.codigo !== codigo ? [r] : cantidad > 0 ? [{ ...r, cantidad }] : [])),
    }));
    enfocar();
  };

  async function cobrar() {
    if (!renglones.length || cobrando) return;
    setError('');
    if (metodo === 'efectivo' && recibido.trim()) {
      if (recibidoCentavos === null) return setError('Escribe en pesos cuánto te dieron, por ejemplo 200');
      if (recibidoCentavos < total) return setError(`Faltan ${formatoPesos(total - recibidoCentavos)} para completar el pago`);
    }
    setCobrando(true);
    try {
      const venta = await window.api.ventas.cobrar({
        id: ticket.id,
        totalVisto: total,
        metodoPago: metodo,
        renglones: renglones.map(({ codigo, cantidad }) => ({ codigo, cantidad })),
      });
      setAviso(`Venta de ${formatoPesos(venta.total)} cobrada.` + (cambio ? ` Cambio: ${formatoPesos(cambio)}` : ''));
      setCobrada({ ventaId: ticket.id, recibido: cambio === null ? undefined : recibidoCentavos! });
      setTicket(ticketVacio());
      setRecibido('');
      setMetodo('efectivo');
    } catch (e) {
      setError((e as Error).message);
      await actualizarPrecios().catch(() => undefined);
    }
    setCobrando(false);
    enfocar();
  }

  async function imprimir() {
    setError('');
    setImprimiendo(true);
    try {
      await window.api.impresion.ticket(cobrada!);
    } catch (e) {
      setError((e as Error).message);
    }
    setImprimiendo(false);
    enfocar();
  }

  if (codigoNuevo) {
    return (
      <FormularioProducto
        codigoInicial={codigoNuevo}
        onCerrar={(guardado) => {
          const p = guardado?.presentaciones.find((x) => x.codigo === codigoNuevo);
          if (guardado?.activo && p) setTicket((t) => agregar(t, guardado, p.id));
          setCodigoNuevo(undefined);
        }}
      />
    );
  }

  return (
    <>
      <div className="encabezado">
        <h1>Caja</h1>
        <span>Cobra {sesion.nombre}</span>
        <button
          onClick={() => {
            if (renglones.length) return setError('Cobra o vacía el ticket antes de cerrar el turno');
            onCerrarTurno();
          }}
        >
          Cerrar turno
        </button>
      </div>

      <CampoEscaner
        ref={escaner}
        indicacion="Escanea, o escribe el código o el nombre"
        onCodigo={(c) => void escanear(c)}
        onTexto={(t) => void buscarNombre(t).catch((e: Error) => setError(e.message))}
      />
      {coincidencias.length > 0 && (
        <ul className="coincidencias" aria-label="Productos que coinciden">
          {coincidencias.flatMap((p) =>
            p.presentaciones.map((pr) => (
              <li key={pr.id}>
                <button onClick={() => elegir(p, pr.id)}>
                  <span>
                    {p.nombre} <small>{pr.nombre}</small>
                  </span>
                  {formatoPesos(pr.precioVenta)}
                </button>
              </li>
            )),
          )}
        </ul>
      )}
      {error && <p role="alert">{error}</p>}
      {aviso && (
        <div className="encabezado cobrada">
          <p role="status" className="resultado">
            {aviso}
          </p>
          <button disabled={imprimiendo} onClick={() => void imprimir()}>
            Imprimir ticket
          </button>
        </div>
      )}

      <div className="caja">
        <section aria-label="Ticket">
          {renglones.length === 0 ? (
            <p>Escanea un producto para empezar el ticket.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Cantidad</th>
                  <th className="num">Importe</th>
                </tr>
              </thead>
              <tbody>
                {renglones.map((r) => (
                  <tr key={r.codigo}>
                    <td>
                      {r.nombre}
                      <small>
                        {r.presentacion}, {formatoPesos(r.precioVenta)}
                      </small>
                    </td>
                    <td>
                      <div className="cantidad">
                        <button
                          aria-label={r.cantidad > 1 ? `Quitar uno de ${r.nombre}, ${r.presentacion}` : `Quitar ${r.nombre}, ${r.presentacion}, del ticket`}
                          onClick={() => cambiarCantidad(r.codigo, r.cantidad - 1)}
                        >
                          −
                        </button>
                        <Cantidad
                          key={`${r.cantidad}${porPesar === r.codigo}`}
                          enfocar={porPesar === r.codigo}
                          renglon={r}
                          onCambio={(n) => cambiarCantidad(r.codigo, n)}
                          onCodigo={(c) => void escanear(c)}
                        />
                        <button aria-label={`Agregar uno de ${r.nombre}, ${r.presentacion}`} onClick={() => cambiarCantidad(r.codigo, r.cantidad + 1)}>
                          +
                        </button>
                      </div>
                    </td>
                    <td className="num">{formatoPesos(importe(r.precioVenta, r.cantidad))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {renglones.length > 0 && (
          <section className="pago" aria-label="Pago">
            <p className="total">
              Total <strong>{formatoPesos(total)}</strong>
            </p>
            <div role="group" aria-label="Forma de pago" className="metodos">
              {METODOS.map((m) => (
                <button
                  key={m}
                  aria-pressed={m === metodo}
                  onClick={() => {
                    setMetodo(m);
                    enfocar();
                  }}
                >
                  {NOMBRES[m]}
                </button>
              ))}
            </div>
            {metodo === 'efectivo' && (
              <label>
                Cuánto te dieron ($, opcional)
                <input
                  inputMode="decimal"
                  value={recibido}
                  onChange={(e) => {
                    setRecibido(e.target.value);
                    setError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    if (!pareceCodigo(recibido)) return void cobrar();
                    setRecibido('');
                    void escanear(normalizar(recibido));
                  }}
                />
              </label>
            )}
            {cambio !== null && cambio >= 0 && !pareceCodigo(recibido) && (
              <p className="total">
                Cambio <strong>{formatoPesos(cambio)}</strong>
              </p>
            )}
            <button className="principal" disabled={cobrando} onClick={() => void cobrar()}>
              Cobrar
            </button>
            <button
              disabled={cobrando}
              onClick={() => {
                setTicket(ticketVacio());
                setRecibido('');
                setError('');
                enfocar();
              }}
            >
              Vaciar ticket
            </button>
          </section>
        )}
      </div>
    </>
  );
}

type CantidadProps = {
  renglon: RenglonTicket;
  enfocar: boolean;
  onCambio: (n: number) => void;
  onCodigo: (c: string) => void;
};

/** Acepta decimales para granel (0.350) y se aplica con Enter o al salir del campo. */
function Cantidad({ renglon, enfocar, onCambio, onCodigo }: CantidadProps) {
  const [texto, setTexto] = useState(String(renglon.cantidad));

  function aplicar(conEnter: boolean) {
    const t = texto.trim();
    if (t === String(renglon.cantidad)) return conEnter && onCambio(renglon.cantidad);
    setTexto(String(renglon.cantidad));
    if (pareceCodigo(t)) return conEnter && onCodigo(normalizar(t));
    if (/^(\d{1,4}(\.\d{1,3})?|\.\d{1,3})$/.test(t) && Number(t) > 0) onCambio(Number(t));
  }

  return (
    <input
      inputMode="decimal"
      aria-label={`Cantidad de ${renglon.nombre}, ${renglon.presentacion}`}
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
      autoFocus={enfocar}
      onFocus={(e) => e.target.select()}
      onBlur={() => aplicar(false)}
      onKeyDown={(e) => e.key === 'Enter' && aplicar(true)}
    />
  );
}
