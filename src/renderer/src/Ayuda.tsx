import { createContext, use, useEffect, useRef, type ReactNode } from 'react';
import { AYUDA, temaDe, type IdTema, type Tema } from '../../compartido/ayuda';

/** Abre la ayuda, en un tema o en la lista completa */
export const AbrirAyuda = createContext<(tema?: IdTema) => void>(() => undefined);

export function BotonAyuda({ tema, children }: { tema: IdTema; children: ReactNode }) {
  const abrir = use(AbrirAyuda);
  return (
    <button type="button" className="enlace" onClick={() => abrir(tema)}>
      {children}
    </button>
  );
}

/** Un aviso de error; si la ayuda lo explica, ofrece abrirla ahí */
export function Aviso({ children: mensaje }: { children: string }) {
  if (!mensaje) return null;
  const tema = temaDe(mensaje);
  return (
    <div className="aviso">
      <p role="alert">{mensaje}</p>
      {tema && <BotonAyuda tema={tema}>¿Qué hago?</BotonAyuda>}
    </div>
  );
}

/** Va encima de la pantalla para no perder lo que está a medias; al cerrar, el cursor vuelve a donde estaba. */
export function Ayuda({ tema, onCerrar }: { tema?: IdTema; onCerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const abierto = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const d = dialogo.current!;
    // Sin limpieza que lo cierre: en desarrollo React monta dos veces, y ese cierre quitaría la ayuda recién abierta
    if (!d.open) d.showModal();
    abierto.current?.scrollIntoView({ block: 'start' });
    abierto.current?.querySelector('summary')?.focus({ preventScroll: true });
  }, []);

  return (
    <dialog
      ref={dialogo}
      className="ayuda"
      aria-labelledby="titulo-ayuda"
      onClose={() => {
        // Si quedara en el botón que abrió la ayuda, el Enter del lector la abriría otra vez
        if (document.activeElement instanceof HTMLButtonElement) document.querySelector<HTMLElement>('.escaner')?.focus();
        onCerrar();
      }}
      onClick={(e) => e.target === e.currentTarget && dialogo.current!.close()}
    >
      <div className="contenido">
        <div className="encabezado">
          <h1 id="titulo-ayuda">¿En qué te trabaste?</h1>
          <button onClick={() => dialogo.current!.close()}>Cerrar ayuda</button>
        </div>
        {AYUDA.map(({ grupo, temas }) => (
          <section key={grupo}>
            <h2>{grupo}</h2>
            {temas.map((t: Tema) => (
              <details key={t.id} name="tema" open={t.id === tema} ref={t.id === tema ? abierto : undefined}>
                <summary>{t.pregunta}</summary>
                <ol className="pasos">
                  {t.pasos.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ol>
                {t.sinDueno && (
                  <p className="sin-dueno">
                    <strong>Si el dueño no contesta</strong>
                    {t.sinDueno}
                  </p>
                )}
              </details>
            ))}
          </section>
        ))}
      </div>
    </dialog>
  );
}
