import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { normalizar } from '../../compartido/codigo';

type Props = {
  /** Si devuelve false, lo escrito se queda en el campo */
  onCodigo: (codigo: string) => void | false;
  /** Avisa mientras se escribe, para buscar por nombre */
  onTexto?: (texto: string) => void;
  indicacion?: string;
  ref?: Ref<HTMLInputElement>;
};

/** El lector escribe como teclado y termina con Enter; este campo toma el foco al aparecer. */
export function CampoEscaner({ onCodigo, onTexto, indicacion = 'Escanea o escribe el código', ref }: Props) {
  const campo = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => campo.current!, []);
  useEffect(() => campo.current?.focus(), []);

  return (
    <input
      ref={campo}
      className="escaner"
      autoComplete="off"
      aria-label="Código de barras"
      placeholder={indicacion}
      onChange={(e) => onTexto?.(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const codigo = normalizar(e.currentTarget.value);
        if (codigo && onCodigo(codigo) === false) return;
        e.currentTarget.value = ''; // listo para el siguiente escaneo
      }}
    />
  );
}
