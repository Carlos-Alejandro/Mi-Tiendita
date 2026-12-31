import { useCallback, useRef, useState, type RefObject } from 'react';
import { formatoPesos } from '../../compartido/dinero';
import type { Producto } from '../../compartido/producto';
import { CampoEscaner } from './CampoEscaner';

type Opciones = {
  /** Empieza una búsqueda: es momento de quitar los avisos anteriores */
  onInicio: () => void;
  onHallado: (producto: Producto, presentacionId: number, como: 'codigo' | 'nombre') => void;
  onNoExiste: (codigo: string) => void;
  onError: (mensaje: string) => void;
};

type Buscador = {
  campo: RefObject<HTMLInputElement | null>;
  enfocar: () => void;
  coincidencias: Producto[];
  escanear: (codigo: string) => Promise<void>;
  escribir: (texto: string) => void;
  elegir: (producto: Producto, presentacionId: number) => void;
};

/** Encuentra un producto por su código o por su nombre; lo comparten Caja y Compras. */
export function useBuscador({ onInicio, onHallado, onNoExiste, onError }: Opciones): Buscador {
  const campo = useRef<HTMLInputElement>(null);
  const ultima = useRef(0);
  const [coincidencias, setCoincidencias] = useState<Producto[]>([]);
  const enfocar = useCallback(() => campo.current?.focus(), []);

  async function porNombre(texto: string): Promise<Producto[]> {
    const turno = ++ultima.current;
    // Los códigos son números: solo se busca por nombre cuando hay letras
    const lista = /\p{L}{2}/u.test(texto) ? await window.api.productos.porNombre(texto) : [];
    // Si ya se escribió algo más, esta respuesta llegó tarde
    if (turno === ultima.current) setCoincidencias(lista);
    return lista;
  }

  function elegir(producto: Producto, presentacionId: number) {
    onInicio();
    setCoincidencias([]);
    campo.current!.value = '';
    onHallado(producto, presentacionId, 'nombre');
  }

  async function escanear(codigo: string) {
    onInicio();
    enfocar();
    try {
      const h = await window.api.productos.buscar(codigo);
      if (h) {
        void porNombre('');
        return onHallado(h.producto, h.presentacionId, 'codigo');
      }
      const lista = await porNombre(codigo);
      const [unico] = lista;
      if (unico && lista.length === 1 && unico.presentaciones.length === 1) {
        return elegir(unico, unico.presentaciones[0]!.id);
      }
      if (lista.length) return;
      if (!/\d/.test(codigo)) return onError(`Ningún producto se llama "${codigo}"`);
      onNoExiste(codigo);
    } catch (e) {
      onError((e as Error).message);
    }
  }

  const escribir = (texto: string) => void porNombre(texto).catch((e: Error) => onError(e.message));

  return { campo, enfocar, coincidencias, escanear, escribir, elegir };
}

export function CampoBuscador({ buscador }: { buscador: Buscador }) {
  return (
    <div className="buscador">
      <CampoEscaner
        ref={buscador.campo}
        indicacion="Escanea, o escribe el nombre o el código"
        onCodigo={(c) => void buscador.escanear(c)}
        onTexto={buscador.escribir}
      />
      {buscador.coincidencias.length > 0 && (
        <ul className="coincidencias" aria-label="Productos que coinciden">
          {buscador.coincidencias.flatMap((p) =>
            p.presentaciones.map((pr) => (
              <li key={pr.id}>
                <button onClick={() => buscador.elegir(p, pr.id)}>
                  <span>
                    {p.nombre} <small>{pr.nombre}</small>
                  </span>
                  {formatoPesos(pr.precioVenta)}
                </button>
              </li>
            )),
          )}
        </ul>
      )}
    </div>
  );
}
