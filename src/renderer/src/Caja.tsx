import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { Corte } from '../../compartido/caja';
import { AbrirTurno } from './AbrirTurno';
import { CerrarTurno } from './CerrarTurno';
import { Cobro } from './Cobro';
import type { TicketAbierto } from './ticket';

type Props = { ticket: TicketAbierto; setTicket: Dispatch<SetStateAction<TicketAbierto>> };

export function Caja({ ticket, setTicket }: Props) {
  const [turno, setTurno] = useState<Corte | null>();
  const [cerrando, setCerrando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    window.api.caja.turno().then(setTurno, (e: Error) => setError(e.message));
  }, []);

  if (error) return <p role="alert">{error}</p>;
  if (turno === undefined) return null;
  if (turno === null) return <AbrirTurno onAbierto={setTurno} />;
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
  return <Cobro cajero={turno.cajero} ticket={ticket} setTicket={setTicket} onCerrarTurno={() => setCerrando(true)} />;
}
