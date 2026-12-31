import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

// Un .xlsx es un ZIP con archivos XML. Aquí solo se lee y escribe lo que usa el catálogo: textos y números de una hoja.
export type Celda = string | number | null;

const LIMITE = 200 * 1024 * 1024;
const NO_ES_EXCEL = 'No se pudo leer el archivo. Ábrelo en Excel y guárdalo como "Libro de Excel (.xlsx)"';

function descomprimir(zip: Buffer): (nombre: string) => string | null {
  // El índice está al final, detrás de un comentario de hasta 65535 bytes
  const fin = zip.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (fin < 0) throw new Error(NO_ES_EXCEL);
  const archivos = new Map<string, { metodo: number; tamano: number; inicio: number }>();
  let p = zip.readUInt32LE(fin + 16);
  for (let i = zip.readUInt16LE(fin + 10); i > 0; i--) {
    const largo = zip.readUInt16LE(p + 28);
    archivos.set(zip.toString('utf8', p + 46, p + 46 + largo), {
      metodo: zip.readUInt16LE(p + 10),
      tamano: zip.readUInt32LE(p + 20),
      inicio: zip.readUInt32LE(p + 42),
    });
    p += 46 + largo + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  return (nombre) => {
    const a = archivos.get(nombre);
    if (!a) return null;
    const desde = a.inicio + 30 + zip.readUInt16LE(a.inicio + 26) + zip.readUInt16LE(a.inicio + 28);
    const datos = zip.subarray(desde, desde + a.tamano);
    return (a.metodo === 0 ? datos : inflateRawSync(datos, { maxOutputLength: LIMITE })).toString('utf8');
  };
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const texto = (xml: string) =>
  xml.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (todo, hex: string, dec: string, nombre: string) =>
    nombre ? (ENTIDADES[nombre] ?? todo) : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)),
  );
const atributo = (etiqueta: string, nombre: string) => new RegExp(`\\s${nombre}="([^"]*)"`).exec(etiqueta)?.[1];
/** Un texto con formatos viene en varios <t>; <rPh> es solo guía de pronunciación */
const textos = (xml: string) =>
  [...xml.replace(/<(\w+:)?rPh\b[\s\S]*?<\/\1?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)</g)]
    .map((m) => texto(m[1]!))
    .join('');

function columna(referencia: string) {
  let n = 0;
  for (const letra of referencia.replace(/\d/g, '')) n = n * 26 + letra.charCodeAt(0) - 64;
  return n - 1;
}

/** Lee la primera hoja. `numero` es el de la fila en Excel, para poder señalarla. */
export function leerExcel(archivo: Buffer): { numero: number; celdas: Celda[] }[] {
  try {
    const abrir = descomprimir(archivo);
    const libro = abrir('xl/workbook.xml') ?? '';
    const hoja = atributo(/<(?:\w+:)?sheet\s[^>]*>/.exec(libro)?.[0] ?? '', 'r:id');
    const relacion = [...(abrir('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<(?:\w+:)?Relationship\s[^>]*>/g)]
      .map((m) => m[0])
      .find((r) => atributo(r, 'Id') === hoja);
    const destino = atributo(relacion ?? '', 'Target') ?? 'worksheets/sheet1.xml';
    const xml = abrir(destino.startsWith('/') ? destino.slice(1) : `xl/${destino}`);
    if (xml === null) throw new Error(NO_ES_EXCEL);
    const compartidos = [
      ...(abrir('xl/sharedStrings.xml') ?? '').matchAll(/<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>/g),
    ].map((m) => textos(m[1]!));

    let anterior = 0;
    return [...xml.matchAll(/<(?:\w+:)?row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)].map((fila) => {
      const numero = Number(atributo(fila[1] ?? '', 'r') ?? anterior + 1);
      anterior = numero;
      const celdas: Celda[] = [];
      for (const c of (fila[2] ?? '').matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const donde = atributo(c[1] ?? '', 'r');
        const tipo = atributo(c[1] ?? '', 't');
        const contenido = c[2] ?? '';
        const valor = /<(?:\w+:)?v(?:\s[^>]*)?>([^<]*)</.exec(contenido)?.[1];
        let celda: Celda = null;
        if (tipo === 'inlineStr') celda = textos(contenido);
        else if (valor !== undefined) {
          if (tipo === 's') celda = compartidos[Number(valor)] ?? null;
          else if (tipo === 'str' || tipo === 'e' || tipo === 'b' || tipo === 'd') celda = texto(valor);
          // Excel guarda 19.99 como 19.989999999999998; él mismo muestra 15 cifras
          else celda = Number(Number(valor).toPrecision(15));
        }
        celdas[donde ? columna(donde) : celdas.length] = celda;
      }
      return { numero, celdas: Array.from(celdas, (c) => c ?? null) };
    });
  } catch (e) {
    throw e instanceof Error && e.message === NO_ES_EXCEL ? e : new Error(NO_ES_EXCEL, { cause: e });
  }
}

const escapar = (t: string) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/** Crea un libro de una hoja. La primera columna va como texto para que Excel no altere los códigos. */
export function escribirExcel(filas: Celda[][]): Buffer {
  const letra = (i: number) => String.fromCharCode(65 + i);
  const cuerpo = filas
    .map((celdas, f) => {
      const xml = celdas.map((v, c) => {
        if (v === null) return '';
        const estilo = f === 0 ? ' s="2"' : c === 0 ? ' s="1"' : '';
        const inicio = `<c r="${letra(c)}${f + 1}"${estilo}`;
        return typeof v === 'number'
          ? `${inicio}><v>${v}</v></c>`
          : `${inicio} t="inlineStr"><is><t xml:space="preserve">${escapar(v)}</t></is></c>`;
      });
      return `<row r="${f + 1}">${xml.join('')}</row>`;
    })
    .join('');
  const N = 'http://schemas.openxmlformats.org';
  const cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const tipo = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return comprimir({
    '[Content_Types].xml': `${cab}<Types xmlns="${N}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${tipo}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${tipo}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${tipo}.styles+xml"/></Types>`,
    '_rels/.rels': `${cab}<Relationships xmlns="${N}/package/2006/relationships"><Relationship Id="rId1" Type="${N}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${cab}<workbook xmlns="${N}/spreadsheetml/2006/main" xmlns:r="${N}/officeDocument/2006/relationships"><sheets><sheet name="Productos" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${cab}<Relationships xmlns="${N}/package/2006/relationships"><Relationship Id="rId1" Type="${N}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${N}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${cab}<styleSheet xmlns="${N}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${cab}<worksheet xmlns="${N}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="18" style="1" customWidth="1"/><col min="2" max="2" width="44" customWidth="1"/><col min="3" max="8" width="16" customWidth="1"/></cols><sheetData>${cuerpo}</sheetData></worksheet>`,
  });
}

function comprimir(archivos: Record<string, string>): Buffer {
  const partes: Buffer[] = [];
  const indice: Buffer[] = [];
  let posicion = 0;
  for (const [nombre, contenido] of Object.entries(archivos)) {
    const datos = Buffer.from(contenido);
    const comprimido = deflateRawSync(datos);
    // Los campos comunes a la cabecera del archivo y a su entrada en el índice
    const comun = Buffer.alloc(26);
    comun.writeUInt16LE(20, 0);
    comun.writeUInt16LE(8, 4);
    comun.writeUInt16LE(0x21, 8); // 1 de enero de 1980: la fecha no importa
    comun.writeUInt32LE(crc32(datos), 10);
    comun.writeUInt32LE(comprimido.length, 14);
    comun.writeUInt32LE(datos.length, 18);
    comun.writeUInt16LE(nombre.length, 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), comun, Buffer.from(nombre), comprimido]);
    const final = Buffer.alloc(14);
    final.writeUInt32LE(posicion, 10);
    indice.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), comun, final, Buffer.from(nombre));
    partes.push(local);
    posicion += local.length;
  }
  const central = Buffer.concat(indice);
  const fin = Buffer.alloc(22);
  fin.write('PK\x05\x06', 'latin1');
  fin.writeUInt16LE(partes.length, 8);
  fin.writeUInt16LE(partes.length, 10);
  fin.writeUInt32LE(central.length, 12);
  fin.writeUInt32LE(posicion, 16);
  return Buffer.concat([...partes, central, fin]);
}
