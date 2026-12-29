// Contrato entre la interfaz y el proceso principal.
// La interfaz solo puede pedir lo que aparece aquí.
export type EstadoBase = {
  versionSqlite: string;
  ruta: string;
  /** false la primera vez que se abre la app; true cuando la base ya estaba guardada */
  yaExistia: boolean;
};

export type Api = {
  base: { estado: () => Promise<EstadoBase> };
};
