export type Tema = {
  id: string;
  pregunta: string;
  pasos: string[];
  /** Qué hacer cuando la solución depende del dueño y no se le encuentra */
  sinDueno?: string;
  /** Avisos de la app que se resuelven con este tema */
  avisos?: RegExp;
};

export const AYUDA = [
  {
    grupo: 'Al cobrar',
    temas: [
      {
        id: 'lector',
        pregunta: 'El lector no escribe nada',
        pasos: [
          'Haz clic en el campo grande de Caja y escanea otra vez: el lector escribe donde está el cursor.',
          'Desconecta el cable del lector y conéctalo de nuevo. Si es inalámbrico, revisa que tenga carga.',
          'Mientras tanto, escribe el número que está debajo de las barras y presiona Enter, o busca el producto por su nombre.',
        ],
      },
      {
        id: 'producto',
        pregunta: 'Un producto no aparece o está desactivado',
        avisos: /no está registrado|está desactivado|Ningún producto se llama/,
        pasos: [
          'Escanéalo otra vez, por si se leyó mal.',
          'Busca una sola palabra de su nombre, por ejemplo "leche".',
          'No lo cobres como si fuera otro producto: el stock de los dos quedaría mal.',
        ],
        sinDueno:
          'Solo el dueño puede registrarlo o activarlo. Si tienes permiso de venderlo, anota en papel el producto, la cantidad y el precio, y guarda ese dinero fuera del cajón para que el corte cuadre.',
      },
      {
        id: 'precio',
        pregunta: 'El precio está mal o cambió',
        avisos: /Cambió un precio/,
        pasos: [
          'Si la app avisa que cambió un precio, dile al cliente el total nuevo y pulsa Cobrar otra vez.',
          'Revisa qué elegiste: la pieza, la caja y el kilo tienen precios distintos.',
        ],
        sinDueno: 'Solo el dueño puede cambiar precios. Anota el producto y el precio correcto para que lo corrija.',
      },
      {
        id: 'peso',
        pregunta: 'Cómo cobro algo por kilo',
        avisos: /Escribe cuánto pesa|pasa de \d+ kilos/,
        pasos: [
          'Pésalo en la báscula. La app no la lee: tú escribes el peso.',
          'En Caja, escribe el nombre o el código y presiona Enter.',
          'Elige kg o g, igual que marca la báscula, escribe el peso y presiona Enter.',
          'Si piden "2 tomates", pésalos juntos y escribe el peso, no el 2.',
        ],
      },
      {
        id: 'corregir',
        pregunta: 'Puse de más o un producto equivocado',
        avisos: /se cuenta entero|Revisa la cantidad/,
        pasos: [
          'Si aún no cobras, usa − y + para cambiar la cantidad. Cuando queda 1, el − lo quita del ticket.',
          'Lo que va por kilo se quita con ×.',
          'Lo que va por pieza solo acepta números enteros.',
          'Vaciar ticket quita todos los productos para empezar de nuevo.',
        ],
      },
      {
        id: 'cancelar',
        pregunta: 'Ya cobré y me equivoqué',
        pasos: [
          'En Ventas, busca la venta por su hora y su total, y pulsa Cancelar venta.',
          'El dueño escribe su PIN. Los productos regresan al stock.',
          'Después cobra la venta correcta en Caja.',
        ],
        sinDueno:
          'Deja esa venta como está y cobra la correcta. Anota la hora y el total de la equivocada para que el dueño la cancele. Si fue en efectivo, al cerrar el turno faltará ese total: explícalo en la nota.',
      },
      {
        id: 'cobrada',
        pregunta: 'No sé si la venta se cobró',
        pasos: [
          'Entra a Ventas. Si aparece hasta arriba con su hora y su total, ya se cobró: no la cobres otra vez.',
          'Si no aparece, regresa a Caja y cóbrala.',
        ],
      },
      {
        id: 'tarjeta',
        pregunta: 'El cliente paga con tarjeta o transferencia',
        pasos: [
          'La app solo anota la forma de pago. El dinero se cobra en la terminal o en el banco.',
          'Espera a que la terminal apruebe el pago o a ver la transferencia en la cuenta de la tienda.',
          'Después elige Tarjeta o Transferencia y pulsa Cobrar.',
          'Sin internet la app sigue cobrando, pero la terminal puede fallar: pide el pago en efectivo.',
        ],
      },
    ],
  },
  {
    grupo: 'Turno y dinero',
    temas: [
      {
        id: 'turno-ajeno',
        pregunta: 'Otra persona dejó su turno abierto',
        avisos: /El turno abierto es de/,
        pasos: [
          'Pídele que entre con su PIN, cuente el dinero y pulse Cerrar turno.',
          'El dueño también puede cerrarlo desde Caja.',
          'Después entra tú y abre tu turno.',
        ],
        sinDueno:
          'Si esa persona tampoco está, la app no te dejará cobrar. Anota en papel la hora, los productos y el total de cada venta, y guarda ese dinero fuera del cajón. No uses el PIN de otra persona.',
      },
      {
        id: 'corte',
        pregunta: 'Falta o sobra dinero al cerrar el turno',
        pasos: [
          'Pulsa Contar otra vez y cuenta todo, también el efectivo con el que empezaste.',
          'En Ventas, revisa si un pago con tarjeta o transferencia quedó como efectivo.',
          'Recuerda si salió dinero del cajón sin anotarlo en Retirar efectivo.',
          'Si no lo encuentras, cierra el turno: la diferencia queda guardada y el dueño la verá. No pongas ni saques dinero para que cuadre.',
        ],
      },
      {
        id: 'retiro',
        pregunta: 'Hay que pagar algo con dinero del cajón',
        pasos: [
          'En Caja, pulsa Retirar efectivo. Escribe cuánto sale y para qué.',
          'El dueño escribe su PIN. Así ese dinero no aparece como faltante.',
        ],
        sinDueno:
          'Si tienes permiso de pagarlo, guarda el recibo y anota cuánto salió. Al cerrar el turno faltará esa cantidad: entrega el recibo con el corte.',
      },
    ],
  },
  {
    grupo: 'La app y los aparatos',
    temas: [
      {
        id: 'pin',
        pregunta: 'No puedo entrar con mi PIN',
        avisos: /El PIN no es correcto|Demasiados intentos|todavía no tiene PIN/,
        pasos: [
          'Revisa que elegiste tu nombre.',
          'Después de 5 intentos fallidos, espera 30 segundos.',
          'Si lo olvidaste, el dueño te pone uno nuevo en Usuarios.',
        ],
        sinDueno:
          'No hay otra forma de entrar. Anota en papel la hora, los productos y el total de cada venta. No uses el PIN de otra persona.',
      },
      {
        id: 'impresora',
        pregunta: 'No sale el ticket',
        avisos: /No se pudo imprimir|impresora/,
        pasos: [
          'La venta ya está guardada aunque no se imprima: no la cobres otra vez.',
          'Revisa que la impresora esté encendida, conectada y con papel.',
          'Para intentarlo de nuevo, entra a Ventas y pulsa Imprimir ticket.',
        ],
        sinDueno: 'Solo el dueño puede cambiar la impresora. Puedes seguir cobrando; si el cliente lo pide, haz una nota a mano.',
      },
      {
        id: 'apagon',
        pregunta: 'Se fue la luz o se cerró la app',
        pasos: [
          'Abre la app y entra con tu PIN. Lo que ya cobraste sigue guardado y tu turno sigue abierto.',
          'El ticket que estaba a medias se pierde: escanea esos productos otra vez.',
          'Si estabas cobrando, revisa primero en Ventas si esa venta quedó.',
        ],
      },
      {
        id: 'no-abre',
        pregunta: 'La app no abre o no responde',
        pasos: [
          'Espera un minuto. Si sigue igual, ciérrala con la X y ábrela otra vez.',
          'Si no funciona, reinicia la computadora.',
          'Si sale un aviso, tómale una foto para el dueño.',
          'No borres archivos ni desinstales la app. Mientras tanto, anota las ventas en papel con hora, productos y total.',
        ],
      },
    ],
  },
] as const satisfies readonly { grupo: string; temas: readonly Tema[] }[];

export type IdTema = (typeof AYUDA)[number]['temas'][number]['id'];

/** El tema que resuelve un aviso, si hay uno */
export function temaDe(aviso: string): IdTema | undefined {
  for (const { temas } of AYUDA) for (const t of temas) if ('avisos' in t && t.avisos.test(aviso)) return t.id;
  return undefined;
}
