import { useState } from 'react';
import { Caja } from './Caja';
import { Productos } from './Productos';
import { Respaldo } from './Respaldo';
import { ticketVacio } from './ticket';
import { Ventas } from './Ventas';

const PANTALLAS = ['Caja', 'Ventas', 'Productos', 'Respaldo'] as const;

export function App() {
  const [actual, setActual] = useState<(typeof PANTALLAS)[number]>('Caja');
  // Vive aquí para que cambiar de pantalla a media venta no borre el ticket
  const [ticket, setTicket] = useState(ticketVacio);

  return (
    <>
      <nav aria-label="Pantallas">
        {PANTALLAS.map((n) => (
          <button key={n} aria-current={n === actual ? 'page' : undefined} onClick={() => setActual(n)}>
            {n}
          </button>
        ))}
      </nav>
      <main>
        {actual === 'Caja' && <Caja ticket={ticket} setTicket={setTicket} />}
        {actual === 'Ventas' && <Ventas />}
        {actual === 'Productos' && <Productos />}
        {actual === 'Respaldo' && <Respaldo />}
      </main>
    </>
  );
}
