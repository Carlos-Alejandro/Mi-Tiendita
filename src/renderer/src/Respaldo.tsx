import { useEffect, useState } from 'react';
import type { EstadoRespaldo } from '../../compartido/api';

const fecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeStyle: 'short' });

export function Respaldo({ onRestaurado }: { onRestaurado: () => void }) {
  const [estado, setEstado] = useState<EstadoRespaldo>();
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    window.api.respaldo.estado().then(setEstado, (e: Error) => setError(e.message));
  }, []);

  async function hacer(accion: () => Promise<void>) {
    setAviso('');
    setError('');
    setOcupado(true);
    try {
      await accion();
    } catch (e) {
      setError((e as Error).message);
    }
    setOcupado(false);
  }

  const { respaldo } = window.api;
  const problema = error || estado?.error;

  return (
    <>
      <h1>Respaldo</h1>
      {estado && (
        <>
          <p>
            {estado.carpeta
              ? 'La app guarda una copia cada día que se abre.'
              : 'Todavía no hay respaldos: elige dónde guardarlos.'}{' '}
            Usa una USB o una carpeta sincronizada con la nube; una copia en esta misma PC se pierde con ella.
          </p>
          {estado.carpeta && (
            <dl>
              <dt>Carpeta</dt>
              <dd>{estado.carpeta}</dd>
              <dt>Última copia</dt>
              <dd>{estado.ultimo ? fecha.format(new Date(estado.ultimo.fecha)) : 'Ninguna en esta carpeta'}</dd>
            </dl>
          )}
          {problema && <p role="alert">{problema}</p>}
          {aviso && <p role="status">{aviso}</p>}
          <div className="acciones">
            {estado.carpeta && (
              <button
                className="principal"
                disabled={ocupado}
                onClick={() =>
                  void hacer(async () => {
                    const nuevo = await respaldo.respaldarAhora();
                    if (!nuevo.error && nuevo.ultimo?.archivo !== estado.ultimo?.archivo) setAviso('Copia creada.');
                    setEstado(nuevo);
                  })
                }
              >
                Respaldar ahora
              </button>
            )}
            <button
              className={estado.carpeta ? undefined : 'principal'}
              disabled={ocupado}
              onClick={() => void hacer(async () => setEstado(await respaldo.elegirCarpeta()))}
            >
              {estado.carpeta ? 'Cambiar carpeta' : 'Elegir carpeta'}
            </button>
          </div>

          <h2>Recuperar datos</h2>
          <p>Úsalo si cambiaste de PC o se perdió algo. Los datos de la copia reemplazan a los actuales.</p>
          <button
            disabled={ocupado}
            onClick={() =>
              void hacer(async () => {
                if (await respaldo.restaurar()) onRestaurado();
              })
            }
          >
            Restaurar un respaldo
          </button>
        </>
      )}
      {!estado && error && <p role="alert">{error}</p>}
    </>
  );
}
