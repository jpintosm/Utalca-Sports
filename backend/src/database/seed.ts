
import { and, eq, sql } from "drizzle-orm";

import { drizzleDb } from "./db";

import {
  rol,
  usuario,
  tipoEspacio,
  espacioDeportivo,
  horario,
} from "./schema";

import { hashPassword } from "../utils/password";

async function seed(): Promise<void> {
  try {
    console.log("Ejecutando seed...");

    // =====================================
    // ROL ADMINISTRADOR
    // =====================================

    let adminRole = await drizzleDb
      .select()
      .from(rol)
      .where(
        eq(rol.nombre, "Administrador")
      )
      .limit(1);

    if (adminRole.length === 0) {
      adminRole = await drizzleDb
        .insert(rol)
        .values({
          nombre: "Administrador",
        })
        .returning();
    }

    // =====================================
    // ROL USUARIO
    // =====================================

    const userRole = await drizzleDb
      .select()
      .from(rol)
      .where(
        eq(rol.nombre, "Usuario")
      )
      .limit(1);

    if (userRole.length === 0) {
      await drizzleDb
        .insert(rol)
        .values({
          nombre: "Usuario",
        });
    }

    // =====================================
    // USUARIO ADMINISTRADOR
    // =====================================

    const adminEmail = process.env.ADMIN_EMAIL;
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (!adminEmail || !adminPassword) {
      throw new Error(
        "ADMIN_EMAIL y ADMIN_PASSWORD deben estar configurados"
      );
    }

    if (
      adminPassword.length < 16 ||
      Buffer.byteLength(adminPassword, "utf8") > 72
    ) {
      throw new Error(
        "Longitud de contraseña administrativa inválida"
      );
    }

    const adminUser = await drizzleDb
      .select()
      .from(usuario)
      .where(
        eq(usuario.correo, adminEmail)
      )
      .limit(1);

    if (adminUser.length === 0) {
      await drizzleDb
        .insert(usuario)
        .values({
          nombre: "Admin",
          apellido: "UTalca",
          correo: adminEmail,
          contrasena: await hashPassword(adminPassword),
          id_rol: adminRole[0].id_rol,
          estado: "Activo",
        });
    }

    // =====================================
    // TIPO DE ESPACIO DE PRUEBA
    // =====================================

    let tipoCancha = await drizzleDb
      .select()
      .from(tipoEspacio)
      .where(
        eq(tipoEspacio.nombre, "Cancha")
      )
      .limit(1);

    if (tipoCancha.length === 0) {
      tipoCancha = await drizzleDb
        .insert(tipoEspacio)
        .values({
          nombre: "Cancha",
        })
        .returning();
    }

    // =====================================
    // ESPACIO DEPORTIVO DE PRUEBA
    // =====================================

    let cancha = await drizzleDb
      .select()
      .from(espacioDeportivo)
      .where(
        eq(
          espacioDeportivo.nombre,
          "Cancha de fútbol 1"
        )
      )
      .limit(1);

    if (cancha.length === 0) {
      cancha = await drizzleDb
        .insert(espacioDeportivo)
        .values({
          id_tipo: tipoCancha[0].id_tipo,
          nombre: "Cancha de fútbol 1",
          ubicacion: "Campus Talca",
          descripcion:
            "Cancha deportiva para pruebas del sistema",
          precio: 10000,
          estado: "Habilitado",
        })
        .returning();
    }

    // =====================================
    // HORARIO DE PRUEBA
    // =====================================

    // Generar una fecha correspondiente al día
    // siguiente, considerando la hora de Chile.

    const fechaPrueba = sql<string>`
      (clock_timestamp() AT TIME ZONE 'America/Santiago')::date + 1
    `;

    // Comprobar que el horario no exista.

    const horarioExistente = await drizzleDb
      .select()
      .from(horario)
      .where(
        and(
          eq(
            horario.id_espacio,
            cancha[0].id_espacio
          ),
          eq(
            horario.fecha,
            fechaPrueba
          ),
          eq(
            horario.hora_inicio,
            "10:00:00"
          ),
          eq(
            horario.hora_fin,
            "11:00:00"
          )
        )
      )
      .limit(1);

    // Crear el horario únicamente si no existe.

    if (horarioExistente.length === 0) {
      await drizzleDb
        .insert(horario)
        .values({
          id_espacio: cancha[0].id_espacio,
          fecha: fechaPrueba,
          hora_inicio: "10:00:00",
          hora_fin: "11:00:00",
          estado: "Habilitado",
        });
    }

    // =====================================
    // FINALIZACIÓN
    // =====================================

    console.log(
      "Seed ejecutado correctamente"
    );

    process.exit(0);

  } catch (error) {

    console.error(
      "Error al ejecutar seed:",
      error instanceof Error
        ? error.name
        : "Error desconocido"
    );

    process.exit(1);
  }
}

seed();
