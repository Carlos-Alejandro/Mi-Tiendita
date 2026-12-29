import { useEffect, useState } from 'react';
import type { Corte, Usuario } from '../../compartido/caja';
import { aCentavos } from '../../compartido/dinero';

const NUEVO = 'nuevo';

export function AbrirTurno({ onAbierto }: { onAbierto: (c: Corte) => void }) {
  const [usuarios, setUsuarios] = useState<Usuario[]>();
  const [elegido, setElegido] = useState('');
  const [nombre, setNombre] = useState('');
  const [fondo, setFondo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    window.api.usuarios.listar().then(
      (us) => {
        setUsuarios(us);
        setElegido(us.length === 0 ? NUEVO : us.length === 1 ? String(us[0]!.id) : '');
      },
      (e: Error) => setError(e.message),
    );
  }, []);

  async function abrir() {
    setError('');
    if (!elegido) return setError('Elige quién cobra');
    const centavos = aCentavos(fondo);
    if (centavos === null) return setError('Escribe con cuánto efectivo empiezas; si no hay, pon 0');
    setOcupado(true);
    try {
      let usuarioId = Number(elegido);
      if (elegido === NUEVO) {
        const u = await window.api.usuarios.crear(nombre);
        // Si falla la apertura, el siguiente intento ya no debe crearlo otra vez
        setUsuarios((us) => [...(us ?? []), u]);
        setElegido(String(u.id));
        usuarioId = u.id;
      }
      onAbierto(await window.api.caja.abrir({ usuarioId, fondo: centavos }));
    } catch (e) {
      setError((e as Error).message);
      setOcupado(false);
    }
  }

  if (!usuarios) return error ? <p role="alert">{error}</p> : null;

  return (
    <form
      className="angosto"
      onSubmit={(e) => {
        e.preventDefault();
        void abrir();
      }}
    >
      <h1>Abrir turno</h1>
      {usuarios.length > 0 && (
        <label>
          Quién cobra
          <select value={elegido} onChange={(e) => setElegido(e.target.value)}>
            <option value="" disabled>
              Elige un nombre
            </option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
            <option value={NUEVO}>Agregar a otra persona…</option>
          </select>
        </label>
      )}
      {elegido === NUEVO && (
        <label>
          Nombre de quien cobra
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
        </label>
      )}
      <label>
        Efectivo en el cajón al empezar ($)
        <input inputMode="decimal" value={fondo} onChange={(e) => setFondo(e.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="acciones">
        <button type="submit" className="principal" disabled={ocupado}>
          Abrir turno
        </button>
      </div>
    </form>
  );
}
