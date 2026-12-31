import { useRef, useState } from 'react';
import type { Corte } from '../../compartido/caja';
import { aCentavos, formatoPesos } from '../../compartido/dinero';
import { fechaLocal } from '../../compartido/fecha';
import { BotonAyuda } from './Ayuda';
import { CampoPin } from './CampoPin';

type Props = { turno: Corte; onCambio: (turno: Corte) => void; onVolver: () => void };

export function RetirarEfectivo({ turno, onCambio, onVolver }: Props) {
  const [texto, setTexto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const enviando = useRef(false);

  async function enviar(accion: () => Promise<Corte>, listo: string) {
    if (enviando.current) return false;
    enviando.current = true;
    setError('');
    setAviso('');
    try {
      onCambio(await accion());
      setAviso(listo);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      enviando.current = false;
    }
  }

  async function retirar() {
    setAviso('');
    const monto = aCentavos(texto);
    if (!monto) return setError('Escribe cuánto sale en pesos, por ejemplo 350');
    if (!motivo.trim()) return setError('Escribe para qué es el dinero');
    const guardado = await enviar(
      () => window.api.caja.retirar({ monto, motivo, pinDueno: pin }),
      `Retiro de ${formatoPesos(monto)} guardado.`,
    );
    setPin('');
    if (!guardado) return;
    setTexto('');
    setMotivo('');
  }

  return (
    <>
      <form
        className="angosto"
        onKeyDown={(e) => e.key === 'Escape' && onVolver()}
        onSubmit={(e) => {
          e.preventDefault();
          void retirar();
        }}
      >
        <h1>Retirar efectivo</h1>
        <p>Anota el dinero que sale del cajón para que no aparezca como faltante al cerrar el turno.</p>
        <label>
          ¿Cuánto sale? ($)
          <input inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus />
        </label>
        <label>
          ¿Para qué?
          <input
            value={motivo}
            maxLength={200}
            placeholder="Por ejemplo: pago al repartidor de refrescos"
            onChange={(e) => setMotivo(e.target.value)}
          />
        </label>
        <CampoPin etiqueta="PIN del dueño" valor={pin} onCambio={setPin} />
        <BotonAyuda tema="retiro">¿No está el dueño?</BotonAyuda>
        {error && <p role="alert">{error}</p>}
        {aviso && <p role="status">{aviso}</p>}
        <div className="acciones">
          <button type="submit" className="principal">
            Guardar retiro
          </button>
          <button type="button" onClick={onVolver}>
            Volver a la caja
          </button>
        </div>
      </form>

      {turno.retiros.length > 0 && (
        <>
          <h2>Retiros de este turno</h2>
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Para qué</th>
                <th className="num">Cantidad</th>
                <th>
                  <span className="oculto">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {turno.retiros.map((r) => (
                <tr key={r.id} className={r.anulado ? 'inactivo' : undefined}>
                  <td className="fecha">{fechaLocal(r.creadoEn)}</td>
                  <td>{r.motivo}</td>
                  <td className="num">{formatoPesos(r.monto)}</td>
                  <td>
                    {r.anulado ? (
                      'Anulado'
                    ) : (
                      <button
                        aria-label={`Anular retiro de ${formatoPesos(r.monto)}`}
                        onClick={() =>
                          void enviar(
                            () => window.api.caja.anularRetiro(r.id),
                            `Retiro de ${formatoPesos(r.monto)} anulado: ese dinero debe estar en el cajón.`,
                          )
                        }
                      >
                        Anular
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
