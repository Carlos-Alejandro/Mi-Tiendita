import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { normalizar } from '../../compartido/codigo';

/** El lector escribe como teclado y termina con Enter; este campo toma el foco al aparecer. */
export function CampoEscaner({ onCodigo, ref }: { onCodigo: (codigo: string) => void; ref?: Ref<HTMLInputElement> }) {
  const campo = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => campo.current!, []);
  useEffect(() => campo.current?.focus(), []);

  return (
    <input
      ref={campo}
      className="escaner"
      autoComplete="off"
      aria-label="Código de barras"
      placeholder="Escanea o escribe el código"
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const codigo = normalizar(e.currentTarget.value);
        e.currentTarget.value = ''; // listo para el siguiente escaneo
        if (codigo) onCodigo(codigo);
      }}
    />
  );
}
