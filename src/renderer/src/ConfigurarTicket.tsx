import { useEffect, useState } from 'react';
import { ANCHOS, type ConfigTicket } from '../../compartido/impresion';

export function ConfigurarTicket() {
  const [impresoras, setImpresoras] = useState<string[]>();
  const [datos, setDatos] = useState<ConfigTicket>({ tienda: '', impresora: '', ancho: 58 });
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    window.api.impresion.config().then(
      (c) => {
        setImpresoras(c.impresoras);
        if (c.actual) setDatos(c.actual);
      },
      (e: Error) => setError(e.message),
    );
  }, []);

  const cambiar = (cambio: Partial<ConfigTicket>) => {
    setDatos((d) => ({ ...d, ...cambio }));
    setAviso('');
    setError('');
  };

  async function guardar() {
    try {
      await window.api.impresion.guardar(datos);
      setAviso('Guardado. Para probar, imprime una venta desde Ventas.');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!impresoras) return error ? <p role="alert">{error}</p> : null;
  const falta = datos.impresora && !impresoras.includes(datos.impresora);

  return (
    <form
      className="angosto"
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <h1>Ticket</h1>
      <label>
        Nombre de la tienda
        <input value={datos.tienda} onChange={(e) => cambiar({ tienda: e.target.value })} />
      </label>
      <label>
        Impresora
        <select value={datos.impresora} onChange={(e) => cambiar({ impresora: e.target.value })}>
          <option value="" disabled>
            Elige una impresora
          </option>
          {falta && <option value={datos.impresora}>{datos.impresora} (no conectada)</option>}
          {impresoras.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
        <small>Aparecen las que ya están instaladas en Windows.</small>
      </label>
      <label>
        Ancho del papel
        <select value={datos.ancho} onChange={(e) => cambiar({ ancho: Number(e.target.value) as ConfigTicket['ancho'] })}>
          {ANCHOS.map((a) => (
            <option key={a} value={a}>
              {a} mm
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {aviso && <p role="status">{aviso}</p>}
      <div className="acciones">
        <button type="submit" className="principal">
          Guardar
        </button>
      </div>
    </form>
  );
}
