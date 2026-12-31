import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { importe, METODOS, type Metodo } from '../../compartido/caja';
import { normalizar, pareceCodigo } from '../../compartido/codigo';
import { aCentavos, formatoPesos } from '../../compartido/dinero';
import { aKilos, cambiarUnidad, MAXIMO_KILOS, pesaDemasiado, sonGramos, unidadDudosa } from '../../compartido/peso';
import type { Sesion } from '../../compartido/usuario';
import { noSeParte, unidadDe, type Producto } from '../../compartido/producto';
import { Aviso } from './Ayuda';
import { CampoBuscador, useBuscador } from './Buscador';
import { FormularioProducto } from './FormularioProducto';
import { agregar, recordarUnidad, ticketVacio, type RenglonTicket, type TicketAbierto } from './ticket';

const NOMBRES: Record<Metodo, string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' };

type Props = {
  sesion: Sesion;
  ticket: TicketAbierto;
  setTicket: Dispatch<SetStateAction<TicketAbierto>>;
  onRetirar: () => void;
  onCerrarTurno: () => void;
};

export function Cobro({ sesion, ticket, setTicket, onRetirar, onCerrarTurno }: Props) {
  const [metodo, setMetodo] = useState<Metodo>('efectivo');
  const [recibido, setRecibido] = useState('');
  const [codigoNuevo, setCodigoNuevo] = useState<string>();
  // A qué cantidad pasa el cursor; `vez` cambia para volver a enfocar la misma
  const [porPesar, setPorPesar] = useState<{ codigo: string; vez: number }>();
  const pesar = (codigo: string) => setPorPesar((p) => ({ codigo, vez: (p?.vez ?? 0) + 1 }));
  /** La última venta, hasta que empieza la siguiente */
  const [cobrada, setCobrada] = useState<{ ventaId: string; total: number; recibido?: number; cambio: number }>();
  const [imprimiendo, setImprimiendo] = useState(false);
  const [error, setError] = useState('');
  const [cobrando, setCobrando] = useState(false);

  const { renglones } = ticket;
  const total = renglones.reduce((s, r) => s + importe(r.precioVenta, r.cantidad), 0);
  const recibidoCentavos = aCentavos(recibido);
  const cambio = metodo === 'efectivo' && recibidoCentavos !== null ? recibidoCentavos - total : null;

  const buscador = useBuscador({
    onInicio: () => {
      setCobrada(undefined);
      setError('');
    },
    onHallado: (producto: Producto, presentacionId, como) => {
      if (!producto.activo) return setError(`"${producto.nombre}" está desactivado; el dueño puede activarlo en Productos.`);
      const { codigo, nombre } = producto.presentaciones.find((p) => p.id === presentacionId)!;
      const esta = renglones.some((r) => r.codigo === codigo);
      if (como === 'codigo' || !esta) setTicket((t) => agregar(t, producto, presentacionId));
      if (como === 'nombre' || unidadDe(nombre) !== 'pieza') pesar(codigo);
    },
    onNoExiste: (codigo) => {
      if (sesion.rol === 'dueno') return setCodigoNuevo(codigo);
      setError(`El código ${codigo} no está registrado; pídele al dueño que lo agregue`);
    },
    onError: setError,
  });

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

  const cambiarCantidad = (codigo: string, cantidad: number, conEnter = true, aGramos = false) => {
    setPorPesar(undefined);
    setError('');
    setTicket((t) => ({
      ...t,
      renglones: t.renglones.flatMap((r) => (r.codigo !== codigo ? [r] : cantidad > 0 ? [{ ...r, cantidad, enGramos: aGramos || r.enGramos }] : [])),
    }));
    if (aGramos) recordarUnidad(true);
    // Al salir con Tab o clic, el cursor va a donde se eligió
    if (conEnter) buscador.enfocar();
  };

  async function cobrar() {
    if (!renglones.length || cobrando) return;
    setError('');
    const falta = renglones.find((r) => r.cantidad === 0);
    if (falta) {
      pesar(falta.codigo);
      return setError(faltaPeso(falta));
    }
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
      setCobrada({
        ventaId: ticket.id,
        total: venta.total,
        recibido: cambio === null ? undefined : recibidoCentavos!,
        cambio: cambio ?? 0,
      });
      setTicket(ticketVacio());
      setRecibido('');
      setMetodo('efectivo');
    } catch (e) {
      setError((e as Error).message);
      await actualizarPrecios().catch(() => undefined);
    }
    setCobrando(false);
    buscador.enfocar();
  }

  async function imprimir() {
    setError('');
    setImprimiendo(true);
    try {
      await window.api.impresion.ticket({ ventaId: cobrada!.ventaId, recibido: cobrada!.recibido });
    } catch (e) {
      setError((e as Error).message);
    }
    setImprimiendo(false);
    buscador.enfocar();
  }

  if (codigoNuevo) {
    return (
      <FormularioProducto
        codigoInicial={codigoNuevo}
        onCerrar={(guardado) => {
          const p = guardado?.presentaciones.find((x) => x.codigo === codigoNuevo);
          if (guardado?.activo && p) {
            setTicket((t) => agregar(t, guardado, p.id));
            if (unidadDe(p.nombre) !== 'pieza') pesar(p.codigo);
          }
          setCodigoNuevo(undefined);
        }}
      />
    );
  }

  return (
    <>
      <div className="encabezado">
        <h1>Caja</h1>
        <div className="acciones-fila">
          <button onClick={onRetirar}>Retirar efectivo</button>
          <button
            onClick={() => {
              if (renglones.length) return setError('Cobra o vacía el ticket antes de cerrar el turno');
              onCerrarTurno();
            }}
          >
            Cerrar turno
          </button>
        </div>
      </div>

      <div className="caja">
        <section aria-label="Ticket">
          <CampoBuscador buscador={buscador} />
          <Aviso>{error}</Aviso>
          {renglones.length === 0 ? (
            <div className="vacio">
              <p>Escanea un producto para empezar.</p>
              <p>
                Si no tiene código, escribe su nombre. Si va por kilo, la caja te pide el peso.
              </p>
            </div>
          ) : (
            <>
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
                        <Cantidad
                          foco={porPesar?.codigo === r.codigo ? porPesar.vez : 0}
                          renglon={r}
                          onCambio={(n, conEnter, aGramos) => cambiarCantidad(r.codigo, n, conEnter, aGramos)}
                          onUnidad={(cantidad, enGramos) => {
                            setError('');
                            recordarUnidad(enGramos);
                            setTicket((t) => ({
                              ...t,
                              renglones: t.renglones.map((x) => (x.codigo === r.codigo ? { ...x, cantidad, enGramos } : x)),
                            }));
                            pesar(r.codigo);
                          }}
                          onCodigo={(c) => void buscador.escanear(c)}
                          onError={setError}
                        />
                      </td>
                      <td className="num">{formatoPesos(importe(r.precioVenta, r.cantidad))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button
                className="discreto"
                disabled={cobrando}
                onClick={() => {
                  setTicket(ticketVacio());
                  setRecibido('');
                  setError('');
                  buscador.enfocar();
                }}
              >
                Vaciar ticket
              </button>
            </>
          )}
        </section>

        {cobrada && renglones.length === 0 ? (
          <section className="pago" aria-label="Venta cobrada">
            <p role="status" className="cartel">
              {cobrada.cambio ? 'Entrega de cambio' : 'Cobrado'}
              <strong>{formatoPesos(cobrada.cambio || cobrada.total)}</strong>
              {!!cobrada.cambio && <small>Venta de {formatoPesos(cobrada.total)} cobrada</small>}
            </p>
            <button disabled={imprimiendo} onClick={() => void imprimir()}>
              Imprimir ticket
            </button>
          </section>
        ) : (
          <section className="pago" aria-label="Pago">
            <p className="cartel">
              Total
              <strong>{formatoPesos(total)}</strong>
            </p>
            {renglones.length > 0 && (
              <>
                <div role="group" aria-label="Forma de pago" className="opciones">
                  {METODOS.map((m) => (
                    <button
                      key={m}
                      aria-pressed={m === metodo}
                      onClick={() => {
                        setMetodo(m);
                        buscador.enfocar();
                      }}
                    >
                      {NOMBRES[m]}
                    </button>
                  ))}
                </div>
                {metodo === 'efectivo' && (
                  <label>
                    ¿Con cuánto te pagan? ($)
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
                        void buscador.escanear(normalizar(recibido));
                      }}
                    />
                    <small>Para calcular el cambio. Si te pagan exacto, déjalo vacío.</small>
                  </label>
                )}
                {cambio !== null && cambio >= 0 && !pareceCodigo(recibido) && (
                  <p className="total">
                    Cambio <strong>{formatoPesos(cambio)}</strong>
                  </p>
                )}
              </>
            )}
            <button className="principal" disabled={cobrando || !renglones.length} onClick={() => void cobrar()}>
              Cobrar
            </button>
          </section>
        )}
      </div>
    </>
  );
}

type CantidadProps = {
  renglon: RenglonTicket;
  /** Cada número nuevo lleva el cursor aquí; 0 no lo mueve */
  foco: number;
  onCambio: (n: number, conEnter?: boolean, aGramos?: boolean) => void;
  onUnidad: (kilos: number, enGramos: boolean) => void;
  onCodigo: (c: string) => void;
  onError: (mensaje: string) => void;
};

const faltaPeso = (r: RenglonTicket) => `Escribe cuánto pesa "${r.nombre}"`;
const enPalabras = (kilos: number, enGramos: boolean) => {
  const n = enGramos ? Math.round(kilos * 1000) : kilos;
  return `${n.toLocaleString('es-MX', { maximumFractionDigits: 3 })} ${enGramos ? 'gramo' : 'kilo'}${n === 1 ? '' : 's'}`;
};

/** Lo que se cuenta lleva − y +; lo que se pesa, kilos o gramos. Se aplica con Enter o al salir del campo. */
function Cantidad({ renglon, foco, onCambio, onUnidad, onCodigo, onError }: CantidadProps) {
  const { cantidad, nombre, presentacion } = renglon;
  const granel = unidadDe(presentacion) === 'kilo';
  const enGramos = granel && !!renglon.enGramos;
  const actual = cantidad ? String(enGramos ? Math.round(cantidad * 1000) : cantidad) : '';
  const [texto, setTexto] = useState(actual);
  const [visto, setVisto] = useState(actual);
  const campo = useRef<HTMLInputElement>(null);
  const de = `${nombre}, ${presentacion}`;

  if (visto !== actual) {
    setVisto(actual);
    setTexto(actual);
  }
  useEffect(() => {
    if (!foco) return;
    campo.current?.focus();
    campo.current?.select();
  }, [foco]);

  function aplicar(conEnter: boolean) {
    const t = texto.trim();
    if (t === actual) {
      if (conEnter) return cantidad ? onCambio(cantidad) : onError(faltaPeso(renglon));
      return;
    }
    setTexto(actual);
    if (pareceCodigo(t)) return conEnter && onCodigo(normalizar(t));
    if (!t) return;
    const aGramos = granel && sonGramos(t, enGramos);
    const n = aKilos(t, enGramos || aGramos);
    if (!granel && !Number.isInteger(n)) return onError(noSeParte(nombre));
    if (granel && n > MAXIMO_KILOS) return onError(pesaDemasiado(nombre));
    if (!(n > 0 && n <= 9999)) return onError(`Revisa la cantidad de "${nombre}"`);
    onCambio(n, conEnter, aGramos);
  }

  const entrada = (
    <input
      ref={campo}
      inputMode="decimal"
      aria-label={`Cantidad de ${de}`}
      placeholder={granel ? 'Peso' : undefined}
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={() => aplicar(false)}
      onKeyDown={(e) => e.key === 'Enter' && aplicar(true)}
    />
  );

  if (!granel) {
    return (
      <div className="cantidad">
        <button aria-label={cantidad > 1 ? `Quitar uno de ${de}` : `Quitar ${de}, del ticket`} onClick={() => onCambio(cantidad - 1)}>
          −
        </button>
        {entrada}
        <button aria-label={`Agregar uno de ${de}`} onClick={() => onCambio(cantidad + 1)}>
          +
        </button>
      </div>
    );
  }

  // Se calcula con lo que se va escribiendo, para notar el error antes de Enter
  const kilos = pareceCodigo(texto) ? NaN : aKilos(texto, enGramos);
  const seranGramos = !Number.isNaN(kilos) && sonGramos(texto, enGramos);
  const excede = kilos > MAXIMO_KILOS && aKilos(texto, true) > MAXIMO_KILOS;
  const dudosa = Number(texto) > 0 && unidadDudosa(kilos, enGramos);
  const elegir = (aGramos: boolean) => {
    const n = cambiarUnidad(texto, aGramos);
    onUnidad(n > 0 && n <= MAXIMO_KILOS ? n : cantidad, aGramos);
  };
  return (
    <>
      <div className="cantidad">
        {entrada}
        <div role="group" aria-label={`Unidad de ${de}`} className="unidad">
          {[false, true].map((g) => (
            <button
              key={String(g)}
              aria-label={`${g ? 'Gramos' : 'Kilos'} de ${nombre}`}
              aria-pressed={g === enGramos}
              // Sin esto, el campo pierde el cursor y aplica el número con la unidad anterior
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => (g === enGramos ? campo.current?.focus() : elegir(g))}
            >
              {g ? 'g' : 'kg'}
            </button>
          ))}
        </div>
        <button className="quitar" aria-label={`Quitar ${de}, del ticket`} onClick={() => onCambio(0)}>
          ×
        </button>
      </div>
      {excede ? (
        <small className="descuadre">El máximo son {MAXIMO_KILOS} kilos</small>
      ) : seranGramos ? (
        <small>Se tomará como {texto.trim()} gramos</small>
      ) : dudosa ? (
        <small className="descuadre">
          ¿Seguro que son {enGramos ? `${texto.trim()} gramos` : enPalabras(kilos, false)}?{' '}
          <button className="enlace" onMouseDown={(e) => e.preventDefault()} onClick={() => elegir(!enGramos)}>
            Son {texto.trim()} {enGramos ? 'kilos' : 'gramos'}
          </button>
        </small>
      ) : (
        kilos > 0 && (enGramos ? kilos >= 1 : kilos < 1) && <small>Son {enPalabras(kilos, !enGramos)}</small>
      )}
    </>
  );
}
