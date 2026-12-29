import { useState } from 'react';
import { Caja } from './Caja';
import { compraVacia } from './compra';
import { Compras } from './Compras';
import { Productos } from './Productos';
import { Reportes } from './Reportes';
import { Respaldo } from './Respaldo';
import { ticketVacio } from './ticket';
import { Ventas } from './Ventas';

const PANTALLAS = ['Caja', 'Ventas', 'Productos', 'Compras', 'Reportes', 'Respaldo'] as const;

export function App() {
  const [actual, setActual] = useState<(typeof PANTALLAS)[number]>('Caja');
  // Viven aquí para que cambiar de pantalla no borre lo que está a medias
  const [ticket, setTicket] = useState(ticketVacio);
  const [compra, setCompra] = useState(compraVacia);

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
        {actual === 'Compras' && <Compras compra={compra} setCompra={setCompra} />}
        {actual === 'Reportes' && <Reportes />}
        {actual === 'Respaldo' && <Respaldo />}
      </main>
    </>
  );
}
