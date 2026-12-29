import { useCallback, useEffect, useRef, useState } from 'react';
import type { EstadoAcceso, Sesion } from '../../compartido/usuario';
import { Acceso } from './Acceso';
import { Caja } from './Caja';
import { compraVacia } from './compra';
import { Compras } from './Compras';
import { ConfigurarTicket } from './ConfigurarTicket';
import { Productos } from './Productos';
import { Reportes } from './Reportes';
import { Respaldo } from './Respaldo';
import { ticketVacio } from './ticket';
import { Usuarios } from './Usuarios';
import { Ventas } from './Ventas';

const DEL_CAJERO = ['Caja', 'Ventas'] as const;
const DEL_DUENO = [...DEL_CAJERO, 'Productos', 'Compras', 'Reportes', 'Usuarios', 'Ticket', 'Respaldo'] as const;

export function App() {
  const [acceso, setAcceso] = useState<EstadoAcceso>();
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [actual, setActual] = useState<(typeof DEL_DUENO)[number]>('Caja');
  // Viven aquí para que cambiar de pantalla no borre lo que está a medias
  const [ticket, setTicket] = useState(ticketVacio);
  const [compra, setCompra] = useState(compraVacia);
  const ultimo = useRef<number>(undefined);

  const revisar = useCallback(
    () => window.api.acceso.estado().then(setAcceso, (e: Error) => setError(e.message)),
    [],
  );
  useEffect(() => void revisar(), [revisar]);

  function entrar(sesion: Sesion) {
    // Quien sale y vuelve encuentra lo que dejó; otra persona empieza en limpio
    if (ultimo.current !== sesion.id) {
      setTicket(ticketVacio());
      setCompra(compraVacia());
    }
    ultimo.current = sesion.id;
    setActual('Caja');
    setAviso('');
    setAcceso((a) => a && { ...a, sesion });
  }

  if (error) return <p role="alert">{error}</p>;
  if (!acceso) return null;
  const { sesion } = acceso;
  if (!sesion) return <Acceso estado={acceso} aviso={aviso} onEntrar={entrar} />;

  return (
    <>
      <nav aria-label="Pantallas">
        {(sesion.rol === 'dueno' ? DEL_DUENO : DEL_CAJERO).map((n) => (
          <button key={n} aria-current={n === actual ? 'page' : undefined} onClick={() => setActual(n)}>
            {n}
          </button>
        ))}
        <span className="sesion">{sesion.nombre}</span>
        <button onClick={() => void window.api.acceso.salir().then(revisar)}>Salir</button>
      </nav>
      <main>
        {actual === 'Caja' && <Caja sesion={sesion} ticket={ticket} setTicket={setTicket} />}
        {actual === 'Ventas' && <Ventas />}
        {actual === 'Productos' && <Productos />}
        {actual === 'Compras' && <Compras compra={compra} setCompra={setCompra} />}
        {actual === 'Reportes' && <Reportes />}
        {actual === 'Usuarios' && <Usuarios onCambio={() => void revisar()} />}
        {actual === 'Ticket' && <ConfigurarTicket />}
        {actual === 'Respaldo' && (
          <Respaldo
            onRestaurado={() => {
              setAviso('Respaldo restaurado. Entra otra vez.');
              ultimo.current = undefined;
              void revisar();
            }}
          />
        )}
      </main>
    </>
  );
}
