import { useCallback, useEffect, useRef, useState } from 'react';
import type { EstadoAcceso, Sesion } from '../../compartido/usuario';
import type { IdTema } from '../../compartido/ayuda';
import { Acceso } from './Acceso';
import { AbrirAyuda, Ayuda } from './Ayuda';
import { Caja } from './Caja';
import { compraVacia } from './compra';
import { Compras } from './Compras';
import { ConfigurarTicket } from './ConfigurarTicket';
import { Productos } from './Productos';
import { Reportes } from './Reportes';
import { Respaldo } from './Respaldo';
import { ticketVacio } from './ticket';
import { Turnos } from './Turnos';
import { Usuarios } from './Usuarios';
import { Ventas } from './Ventas';

const DEL_CAJERO = ['Caja', 'Ventas'] as const;
const DIARIAS = [...DEL_CAJERO, 'Productos', 'Compras', 'Reportes', 'Turnos'] as const;
const AJUSTES = ['Usuarios', 'Ticket e impresora', 'Respaldo'] as const;
type Pantalla = (typeof DIARIAS)[number] | (typeof AJUSTES)[number];

export function App() {
  const [acceso, setAcceso] = useState<EstadoAcceso>();
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [actual, setActual] = useState<Pantalla>('Caja');
  // Viven aquí para que cambiar de pantalla no borre lo que está a medias
  const [ticket, setTicket] = useState(ticketVacio);
  const [compra, setCompra] = useState(compraVacia);
  const [ayuda, setAyuda] = useState<{ tema?: IdTema }>();
  const abrirAyuda = useCallback((tema?: IdTema) => setAyuda({ tema }), []);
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
  const panel = ayuda && <Ayuda tema={ayuda.tema} onCerrar={() => setAyuda(undefined)} />;
  if (!sesion) {
    return (
      <AbrirAyuda value={abrirAyuda}>
        <Acceso estado={acceso} aviso={aviso} onEntrar={entrar} />
        {panel}
      </AbrirAyuda>
    );
  }

  const boton = (n: Pantalla) => (
    <button key={n} aria-current={n === actual ? 'page' : undefined} onClick={() => setActual(n)}>
      {n}
    </button>
  );

  return (
    <AbrirAyuda value={abrirAyuda}>
      <div className="app">
        <nav aria-label="Pantallas">
          <p className="rotulo">{acceso.tienda ?? 'Mi Tiendita'}</p>
          <div className="toldo" aria-hidden="true" />
          {(sesion.rol === 'dueno' ? DIARIAS : DEL_CAJERO).map(boton)}
          {sesion.rol === 'dueno' && (
            <div role="group" aria-label="Ajustes" className="ajustes">
              {AJUSTES.map(boton)}
            </div>
          )}
          <div className="sesion">
            <button onClick={() => abrirAyuda()}>Ayuda</button>
            <strong>{sesion.nombre}</strong>
            <button onClick={() => void window.api.acceso.salir().then(revisar)}>Cambiar de usuario</button>
          </div>
        </nav>
        <main key={actual}>
          {actual === 'Caja' && <Caja sesion={sesion} ticket={ticket} setTicket={setTicket} />}
          {actual === 'Ventas' && <Ventas />}
          {actual === 'Productos' && <Productos />}
          {actual === 'Compras' && <Compras compra={compra} setCompra={setCompra} />}
          {actual === 'Reportes' && <Reportes />}
          {actual === 'Turnos' && <Turnos />}
        {actual === 'Usuarios' && <Usuarios onCambio={() => void revisar()} />}
          {actual === 'Ticket e impresora' && <ConfigurarTicket onGuardado={() => void revisar()} />}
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
      </div>
      {panel}
    </AbrirAyuda>
  );
}
