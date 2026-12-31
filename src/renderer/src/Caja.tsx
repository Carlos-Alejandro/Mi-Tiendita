import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { Corte } from '../../compartido/caja';
import type { Sesion } from '../../compartido/usuario';
import { AbrirTurno } from './AbrirTurno';
import { BotonAyuda } from './Ayuda';
import { CerrarTurno } from './CerrarTurno';
import { Cobro } from './Cobro';
import { RetirarEfectivo } from './RetirarEfectivo';
import type { TicketAbierto } from './ticket';

type Props = { sesion: Sesion; ticket: TicketAbierto; setTicket: Dispatch<SetStateAction<TicketAbierto>> };

export function Caja({ sesion, ticket, setTicket }: Props) {
  const [turno, setTurno] = useState<Corte | null>();
  const [cerrando, setCerrando] = useState(false);
  const [retirando, setRetirando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    window.api.caja.turno().then(setTurno, (e: Error) => setError(e.message));
  }, []);

  if (error) return <p role="alert">{error}</p>;
  if (turno === undefined) return null;
  if (turno === null) return <AbrirTurno cajero={sesion.nombre} onAbierto={setTurno} />;
  if (cerrando) {
    return (
      <CerrarTurno
        onVolver={() => setCerrando(false)}
        onCerrado={() => {
          setCerrando(false);
          setTurno(null);
        }}
      />
    );
  }
  if (turno.usuarioId !== sesion.id) {
    return (
      <>
        <h1>Caja</h1>
        <p>
          {turno.cajero} tiene el turno abierto.{' '}
          {sesion.rol === 'dueno'
            ? 'Para cobrar tú, primero hay que cerrarlo.'
            : `Para cobrar tú, ${turno.cajero} o el dueño deben cerrarlo.`}
        </p>
        {sesion.rol === 'dueno' ? (
          <button onClick={() => setCerrando(true)}>Cerrar turno de {turno.cajero}</button>
        ) : (
          <BotonAyuda tema="turno-ajeno">¿No está ninguno de los dos?</BotonAyuda>
        )}
      </>
    );
  }
  if (retirando) return <RetirarEfectivo turno={turno} onCambio={setTurno} onVolver={() => setRetirando(false)} />;
  return (
    <Cobro
      sesion={sesion}
      ticket={ticket}
      setTicket={setTicket}
      onRetirar={() => setRetirando(true)}
      onCerrarTurno={() => setCerrando(true)}
    />
  );
}
