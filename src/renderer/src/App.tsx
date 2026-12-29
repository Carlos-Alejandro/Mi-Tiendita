import { useState } from 'react';
import { Productos } from './Productos';
import { Respaldo } from './Respaldo';

const PANTALLAS = { Productos, Respaldo };
type Nombre = keyof typeof PANTALLAS;

export function App() {
  const [actual, setActual] = useState<Nombre>('Productos');
  const Pantalla = PANTALLAS[actual];

  return (
    <>
      <nav aria-label="Pantallas">
        {(Object.keys(PANTALLAS) as Nombre[]).map((n) => (
          <button key={n} aria-current={n === actual ? 'page' : undefined} onClick={() => setActual(n)}>
            {n}
          </button>
        ))}
      </nav>
      <main>
        <Pantalla />
      </main>
    </>
  );
}
