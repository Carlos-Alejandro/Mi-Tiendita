import { useCallback, useEffect, useState } from 'react';
import type { Rol, Usuario } from '../../compartido/usuario';
import { CampoPin } from './CampoPin';

const NOMBRES: Record<Rol, string> = { dueno: 'Dueño', cajero: 'Cajero' };

/** `onCambio`: el dueño pudo editarse a sí mismo */
export function Usuarios({ onCambio }: { onCambio: () => void }) {
  const [usuarios, setUsuarios] = useState<Usuario[]>();
  const [editando, setEditando] = useState<Usuario | 'nuevo'>();
  const [error, setError] = useState('');

  const cargar = useCallback(() => window.api.usuarios.listar().then(setUsuarios, (e: Error) => setError(e.message)), []);
  useEffect(() => void cargar(), [cargar]);

  if (editando) {
    return (
      <FormularioUsuario
        usuario={editando === 'nuevo' ? undefined : editando}
        onCerrar={(guardado) => {
          setEditando(undefined);
          if (!guardado) return;
          void cargar();
          onCambio();
        }}
      />
    );
  }

  return (
    <>
      <div className="encabezado">
        <h1>Usuarios</h1>
        <span />
        <button onClick={() => setEditando('nuevo')}>Agregar usuario</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {usuarios && (
        <table>
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Tipo</th>
              <th>Acceso</th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id} className={u.activo ? undefined : 'inactivo'}>
                <td>
                  <button className="enlace" onClick={() => setEditando(u)}>
                    {u.nombre}
                  </button>
                </td>
                <td>{NOMBRES[u.rol]}</td>
                <td>{!u.activo ? 'Desactivado' : u.tienePin ? 'Entra con PIN' : 'Falta asignarle un PIN'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function FormularioUsuario({ usuario, onCerrar }: { usuario?: Usuario; onCerrar: (guardado: boolean) => void }) {
  const [nombre, setNombre] = useState(usuario?.nombre ?? '');
  const [rol, setRol] = useState<Rol>(usuario?.rol ?? 'cajero');
  const [activo, setActivo] = useState(usuario?.activo ?? true);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  async function guardar() {
    try {
      await window.api.usuarios.guardar({ id: usuario?.id, nombre, rol, activo, pin: pin || undefined });
      onCerrar(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form
      className="angosto"
      onKeyDown={(e) => e.key === 'Escape' && onCerrar(false)}
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <h1>{usuario ? 'Editar usuario' : 'Usuario nuevo'}</h1>
      <label>
        Nombre
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
      </label>
      <label>
        Tipo
        <select value={rol} onChange={(e) => setRol(e.target.value as Rol)}>
          <option value="cajero">Cajero</option>
          <option value="dueno">Dueño</option>
        </select>
        <small>
          {rol === 'cajero'
            ? 'Cobra, ve sus ventas y cierra su turno. No ve costos ni ganancias.'
            : 'Ve y cambia todo, y autoriza cancelaciones con su PIN.'}
        </small>
      </label>
      <CampoPin
        etiqueta="PIN de 4 dígitos"
        valor={pin}
        onCambio={setPin}
        nota={usuario?.tienePin ? 'Déjalo vacío para conservar el que ya tiene.' : undefined}
      />
      {usuario && (
        <label className="casilla">
          <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
          Puede entrar a la app
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="acciones">
        <button type="submit" className="principal">
          Guardar
        </button>
        <button type="button" onClick={() => onCerrar(false)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
