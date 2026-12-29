import { useEffect, useState } from 'react';
import type { EstadoBase } from '../../compartido/api';

// Prueba de conexión de la fase 0; la fase 1 la reemplaza por la pantalla de productos
export function App() {
  const [estado, setEstado] = useState<EstadoBase>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    window.api.base.estado().then(setEstado, (e: unknown) => setError(String(e)));
  }, []);

  if (error) return <p role="alert">No se pudo leer la base: {error}</p>;
  if (!estado) return <p>Abriendo la base…</p>;

  return (
    <dl>
      <dt>SQLite</dt>
      <dd>{estado.versionSqlite}</dd>
      <dt>Archivo</dt>
      <dd>{estado.ruta}</dd>
      <dt>¿La base ya existía al abrir?</dt>
      <dd>{estado.yaExistia ? 'Sí' : 'No, se acaba de crear'}</dd>
    </dl>
  );
}
