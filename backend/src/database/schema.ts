
import { sql } from "drizzle-orm";

import {
  pgTable,
  serial,
  integer,
  varchar,
  text,
  numeric,
  date,
  time,
  timestamp,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";

// =====================================
// ROL
// =====================================

export const rol = pgTable("rol", {
  id_rol: serial("id_rol").primaryKey(),

  nombre: varchar("nombre", {
    length: 50,
  }).notNull(),
});

// =====================================
// TIPO DE ESPACIO
// =====================================

export const tipoEspacio = pgTable(
  "tipo_espacio",
  {
    id_tipo: serial("id_tipo").primaryKey(),

    nombre: varchar("nombre", {
      length: 100,
    }).notNull(),
  }
);

// =====================================
// USUARIO
// =====================================

export const usuario = pgTable(
  "usuario",
  {
    id_usuario: serial("id_usuario")
      .primaryKey(),

    nombre: varchar("nombre", {
      length: 100,
    }).notNull(),

    apellido: varchar("apellido", {
      length: 100,
    }).notNull(),

    correo: varchar("correo", {
      length: 150,
    })
      .notNull()
      .unique(),

    contrasena: varchar("contrasena", {
      length: 255,
    }).notNull(),

    id_rol: integer("id_rol")
      .notNull()
      .references(() => rol.id_rol),

    estado: varchar("estado", {
      length: 20,
    }).notNull(),
  },
  (table) => [
    check(
      "usuario_estado_check",
      sql`${table.estado} IN ('Activo', 'Inactivo')`
    ),
  ]
);

// =====================================
// ESPACIO DEPORTIVO
// =====================================

export const espacioDeportivo = pgTable(
  "espacio_deportivo",
  {
    id_espacio: serial("id_espacio")
      .primaryKey(),

    id_tipo: integer("id_tipo")
      .notNull()
      .references(
        () => tipoEspacio.id_tipo
      ),

    nombre: varchar("nombre", {
      length: 150,
    }).notNull(),

    ubicacion: varchar("ubicacion", {
      length: 200,
    }),

    descripcion: text("descripcion"),

    precio: numeric("precio", {
      precision: 10,
      scale: 2,
      mode: "number",
    }),

    estado: varchar("estado", {
      length: 20,
    }).notNull(),
  },
  (table) => [
    check(
      "espacio_estado_check",
      sql`${table.estado} IN ('Habilitado', 'Deshabilitado')`
    ),

    check(
      "espacio_precio_check",
      sql`${table.precio} >= 0 AND ${table.precio} <> 'NaN'::numeric`
    ),
  ]
);

// =====================================
// HORARIO
// =====================================

export const horario = pgTable(
  "horario",
  {
    id_horario: serial("id_horario")
      .primaryKey(),

    id_espacio: integer("id_espacio")
      .notNull()
      .references(
        () => espacioDeportivo.id_espacio
      ),

    fecha: date("fecha", {
      mode: "string",
    }).notNull(),

    hora_inicio: time("hora_inicio")
      .notNull(),

    hora_fin: time("hora_fin")
      .notNull(),

    estado: varchar("estado", {
      length: 20,
    }).notNull(),
  },
  (table) => [
    check(
      "horario_estado_check",
      sql`${table.estado} IN ('Habilitado', 'Deshabilitado')`
    ),

    check(
      "horario_horas_check",
      sql`${table.hora_inicio} < ${table.hora_fin}`
    ),
  ]
);

// =====================================
// RESERVA
// =====================================

export const reserva = pgTable(
  "reserva",
  {
    id_reserva: serial("id_reserva")
      .primaryKey(),

    id_usuario: integer("id_usuario")
      .notNull()
      .references(() => usuario.id_usuario),

    id_horario: integer("id_horario")
      .notNull()
      .references(() => horario.id_horario),

    estado: varchar("estado", {
      length: 20,
    }).notNull(),

    fecha_creacion: timestamp(
      "fecha_creacion",
      {
        mode: "string",
      }
    ).notNull(),
  },
  (table) => [
    uniqueIndex("reserva_activa_horario_unique")
      .on(table.id_horario)
      .where(sql`${table.estado} = 'Activa'`),

    check(
      "reserva_estado_check",
      sql`${table.estado} IN ('Activa', 'Cancelada', 'Finalizada')`
    ),
  ]
);

// =====================================
// BLOQUEO
// =====================================

export const bloqueo = pgTable(
  "bloqueo",
  {
    id_bloqueo: serial("id_bloqueo")
      .primaryKey(),

    id_horario: integer("id_horario")
      .notNull()
      .references(() => horario.id_horario),

    motivo: varchar("motivo", {
      length: 100,
    }).notNull(),

    descripcion: text("descripcion"),

    fecha_creacion: timestamp(
      "fecha_creacion",
      {
        mode: "string",
      }
    ).notNull(),
  },
  (table) => [
    uniqueIndex("bloqueo_horario_unique")
      .on(table.id_horario),
  ]
);



// =====================================
// PAGO ELECTRÓNICO - HU15
// =====================================

export const pago = pgTable(
  "pago",
  {
    id_pago: serial("id_pago")
      .primaryKey(),

    id_reserva: integer("id_reserva")
      .notNull()
      .references(() => reserva.id_reserva),

    monto: integer("monto")
      .notNull(),

    moneda: varchar("moneda", {
      length: 3,
    })
      .notNull()
      .default("CLP"),

    estado: varchar("estado", {
      length: 20,
    })
      .notNull()
      .default("Iniciando"),

    proveedor: varchar("proveedor", {
      length: 30,
    })
      .notNull()
      .default("WebpayIntegracion"),

    orden_compra: varchar("orden_compra", {
      length: 26,
    })
      .notNull()
      .unique(),

    session_id: varchar("session_id", {
      length: 61,
    }).notNull(),

    token: varchar("token", {
      length: 128,
    }).unique(),

    url_pago: text("url_pago"),

    codigo_respuesta: integer(
      "codigo_respuesta"
    ),

    fecha_creacion: timestamp(
      "fecha_creacion",
      {
        mode: "string",
        withTimezone: true,
      }
    )
      .notNull()
      .defaultNow(),

    fecha_actualizacion: timestamp(
      "fecha_actualizacion",
      {
        mode: "string",
        withTimezone: true,
      }
    )
      .notNull()
      .defaultNow(),

    fecha_confirmacion: timestamp(
      "fecha_confirmacion",
      {
        mode: "string",
        withTimezone: true,
      }
    ),
  },

  (table) => [
    check(
      "pago_monto_check",
      sql`${table.monto} > 0`
    ),

    check(
      "pago_moneda_check",
      sql`${table.moneda} = 'CLP'`
    ),

    check(
      "pago_estado_check",
      sql`${table.estado} IN (
        'Iniciando',
        'Pendiente',
        'Aprobado',
        'Rechazado',
        'Anulado',
        'Expirado',
        'EnRevision'
      )`
    ),

    uniqueIndex("pago_vigente_reserva_unique")
      .on(table.id_reserva)
      .where(
        sql`${table.estado} IN (
          'Iniciando',
          'Pendiente',
          'Aprobado',
          'EnRevision'
        )`
      ),
  ]
);
