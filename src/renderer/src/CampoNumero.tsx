import { useRef } from 'react';
import { normalizar, pareceCodigo } from '../../compartido/codigo';

type Props = {
  etiqueta: string;
  valor: string;
  onCambio: (texto: string) => void;
  /** Se escaneó con el foco aquí: el campo recupera lo que tenía */
  onCodigo: (codigo: string) => void;
  onEnter: () => void;
  autoFocus?: boolean;
};

export function CampoNumero({ etiqueta, valor, onCambio, onCodigo, onEnter, autoFocus }: Props) {
  const previo = useRef(valor);
  return (
    <input
      inputMode="decimal"
      aria-label={etiqueta}
      value={valor}
      autoFocus={autoFocus}
      // Con todo seleccionado, un escaneo reemplaza el número en vez de pegarse a él
      onFocus={(e) => {
        previo.current = valor;
        e.target.select();
      }}
      onChange={(e) => onCambio(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        if (!pareceCodigo(valor)) return onEnter();
        onCambio(previo.current);
        onCodigo(normalizar(valor));
      }}
    />
  );
}
