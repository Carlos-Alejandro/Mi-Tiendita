// Cada elemento lleva la base de una versión a la siguiente (pragma user_version).
// Una migración que ya se publicó no se edita: se agrega otra al final.
export const MIGRACIONES: string[] = [
  `
create table usuarios (
  id        integer primary key,
  nombre    text not null unique,
  pin_hash  text,                                -- nulo hasta que exista el acceso con PIN
  activo    integer not null default 1,
  creado_en text not null default (datetime('now'))
);

create table proveedores (
  id                 integer primary key,
  nombre             text not null,
  telefono           text,
  dias_entrega       integer not null default 1, -- lo que tarda en llegar
  dias_entre_pedidos integer not null default 7  -- cada cuánto le compras
);

create table productos (
  id             integer primary key,
  nombre         text not null,
  marca          text,
  categoria      text,
  proveedor_id   integer references proveedores(id),
  stock          real not null default 0,        -- en piezas o kilos
  costo_promedio real not null default 0,        -- centavos por pieza o kilo
  activo         integer not null default 1,
  creado_en      text not null default (datetime('now'))
);

create table presentaciones (
  id           integer primary key,
  producto_id  integer not null references productos(id),
  codigo       text not null unique,             -- texto, nunca número
  nombre       text not null default 'Pieza',    -- Pieza, Caja 24
  factor       real not null default 1 check (factor > 0),
  precio_venta integer not null check (precio_venta >= 0) -- centavos
);

create table ventas (
  id          text primary key,                  -- UUID que genera la caja
  usuario_id  integer not null references usuarios(id), -- quién cobró
  total       integer not null,                  -- centavos
  metodo_pago text not null check (metodo_pago in ('efectivo','tarjeta','transferencia')),
  estado      text not null default 'cobrada' check (estado in ('cobrada','cancelada')),
  creada_en   text not null default (datetime('now'))
);

create table venta_items (
  id              integer primary key,
  venta_id        text not null references ventas(id),
  producto_id     integer not null references productos(id),
  presentacion_id integer not null references presentaciones(id),
  cantidad        real not null check (cantidad > 0),
  factor          real not null,
  importe         integer not null,              -- centavos cobrados en el renglón
  costo_unitario  real not null                  -- centavos por pieza o kilo, ese día
);

create table compras (
  id           integer primary key,
  proveedor_id integer references proveedores(id),
  creada_en    text not null default (datetime('now'))
);

create table compra_items (
  id             integer primary key,
  compra_id      integer not null references compras(id),
  producto_id    integer not null references productos(id),
  cantidad       real not null check (cantidad > 0),       -- piezas o kilos
  costo_unitario real not null check (costo_unitario >= 0) -- centavos
);

create table movimientos (
  id          integer primary key,
  producto_id integer not null references productos(id),
  tipo        text not null check (tipo in ('venta','compra','cancelacion','merma','ajuste')),
  cantidad    real not null,                     -- negativo si sale
  referencia  text,
  creado_en   text not null default (datetime('now'))
);

create index presentaciones_producto on presentaciones (producto_id);
create index ventas_fecha on ventas (creada_en);
create index items_producto on venta_items (producto_id);
create index items_venta on venta_items (venta_id);
create index movimientos_producto on movimientos (producto_id, creado_en);
`,
  `
create table cortes (
  id         integer primary key,
  usuario_id integer not null references usuarios(id),       -- quien cobra en este turno
  fondo      integer not null check (fondo >= 0),            -- centavos en el cajón al abrir
  abierto_en text not null default (datetime('now')),
  cerrado_en text,                                           -- nulo mientras el turno sigue abierto
  esperado   integer,                                        -- centavos que debía haber al cerrar
  contado    integer check (contado >= 0)                    -- centavos que se contaron
);

-- Solo puede haber un turno abierto
create unique index un_corte_abierto on cortes ((cerrado_en is null)) where cerrado_en is null;

alter table ventas add column corte_id integer references cortes(id);
-- El dinero de una cancelación sale del turno en que se cancela, que puede no ser el de la venta
alter table ventas add column cancelada_corte_id integer references cortes(id);
alter table ventas add column cancelada_en text;

create index ventas_corte on ventas (corte_id);
create index ventas_cancelada_corte on ventas (cancelada_corte_id);
`,
  `
alter table usuarios add column rol text not null default 'cajero' check (rol in ('dueno','cajero'));
`,
  `
create table retiros (
  id         integer primary key,
  corte_id   integer not null references cortes(id),
  monto      integer not null check (monto > 0),             -- centavos que salieron del cajón
  motivo     text not null check (motivo <> ''),
  creado_en  text not null default (datetime('now')),
  anulado_en text                                            -- un retiro mal anotado se anula, no se borra
);
create index retiros_corte on retiros (corte_id);
`,
];
