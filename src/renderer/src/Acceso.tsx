import { useState } from 'react';
import type { EstadoAcceso, Sesion } from '../../compartido/usuario';
import { CampoPin } from './CampoPin';

type Props = { estado: EstadoAcceso; aviso: string; onEntrar: (s: Sesion) => void };

export function Acceso({ estado, aviso, onEntrar }: Props) {
  return (
    <main>
      {aviso && <p role="status">{aviso}</p>}
      {estado.configurado ? (
        <Entrar usuarios={estado.usuarios} onEntrar={onEntrar} />
      ) : (
        <CrearDueno usuarios={estado.usuarios} onEntrar={onEntrar} />
      )}
    </main>
  );
}

type FormularioProps = { usuarios: EstadoAcceso['usuarios']; onEntrar: (s: Sesion) => void };

function Entrar({ usuarios, onEntrar }: FormularioProps) {
  const [elegido, setElegido] = useState(usuarios.length === 1 ? String(usuarios[0]!.id) : '');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  async function entrar() {
    try {
      onEntrar(await window.api.acceso.entrar({ usuarioId: Number(elegido), pin }));
    } catch (e) {
      setError((e as Error).message);
      setPin('');
    }
  }

  return (
    <form
      className="angosto"
      onSubmit={(e) => {
        e.preventDefault();
        if (!elegido) return setError('Elige tu nombre');
        void entrar();
      }}
    >
      <h1>Entrar</h1>
      <label>
        Nombre
        <select value={elegido} onChange={(e) => setElegido(e.target.value)} autoFocus={!elegido}>
          <option value="" disabled>
            Elige tu nombre
          </option>
          {usuarios.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nombre}
            </option>
          ))}
        </select>
      </label>
      <CampoPin
        etiqueta="PIN"
        valor={pin}
        onCambio={(p) => {
          setPin(p);
          setError('');
        }}
        autoFocus={!!elegido}
      />
      {error && <p role="alert">{error}</p>}
      <div className="acciones">
        <button type="submit" className="principal">
          Entrar
        </button>
      </div>
    </form>
  );
}

const NUEVO = 'nuevo';

function CrearDueno({ usuarios, onEntrar }: FormularioProps) {
  const [elegido, setElegido] = useState(usuarios.length ? '' : NUEVO);
  const [nombre, setNombre] = useState('');
  const [pin, setPin] = useState('');
  const [repetido, setRepetido] = useState('');
  const [error, setError] = useState('');

  async function crear() {
    if (!elegido) return setError('Elige quién es el dueño');
    if (pin !== repetido) return setError('Los dos PIN no coinciden');
    try {
      const quien = elegido === NUEVO ? { nombre } : { usuarioId: Number(elegido) };
      onEntrar(await window.api.acceso.crearDueno({ ...quien, pin }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form
      className="angosto"
      onSubmit={(e) => {
        e.preventDefault();
        void crear();
      }}
    >
      <h1>Crear el acceso del dueño</h1>
      <p>El dueño puede ver y cambiar todo, y después agrega a los cajeros.</p>
      {usuarios.length > 0 && (
        <label>
          Quién es el dueño
          <select value={elegido} onChange={(e) => setElegido(e.target.value)}>
            <option value="" disabled>
              Elige un nombre
            </option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
            <option value={NUEVO}>Otra persona…</option>
          </select>
        </label>
      )}
      {elegido === NUEVO && (
        <label>
          Nombre del dueño
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
        </label>
      )}
      <CampoPin etiqueta="PIN de 4 dígitos" valor={pin} onCambio={setPin} nota="Anótalo en un lugar seguro: la app no puede mostrártelo después." />
      <CampoPin etiqueta="Repite el PIN" valor={repetido} onCambio={setRepetido} />
      {error && <p role="alert">{error}</p>}
      <div className="acciones">
        <button type="submit" className="principal">
          Crear dueño
        </button>
      </div>
    </form>
  );
}
