import { eq } from "drizzle-orm";
import pool, { drizzleDb } from "../database/db";
import { usuario, rol } from "../database/schema";
import {
  hashPassword,
  isPasswordHash,
} from "../utils/password";

async function migratePasswords(): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    throw new Error(
      "Credenciales administrativas no configuradas"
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

  const updated = await drizzleDb.transaction(async (tx) => {
    const users = await tx
      .select({
        id_usuario: usuario.id_usuario,
        correo: usuario.correo,
        contrasena: usuario.contrasena,
        rol: rol.nombre,
      })
      .from(usuario)
      .innerJoin(rol, eq(usuario.id_rol, rol.id_rol));

    const admin = users.find(
      (user) =>
        user.correo === adminEmail &&
        user.rol === "Administrador"
    );

    if (!admin) {
      throw new Error(
        "No se encontró el administrador configurado"
      );
    }

    let count = 0;

    for (const user of users) {
      if (user.id_usuario === admin.id_usuario) {
        await tx
          .update(usuario)
          .set({
            contrasena: await hashPassword(adminPassword),
          })
          .where(eq(usuario.id_usuario, user.id_usuario));

        count++;
        continue;
      }

      if (isPasswordHash(user.contrasena)) {
        continue;
      }

      await tx
        .update(usuario)
        .set({
          contrasena: await hashPassword(user.contrasena),
        })
        .where(eq(usuario.id_usuario, user.id_usuario));

      count++;
    }

    return count;
  });

  console.log(`Contraseñas actualizadas: ${updated}`);
}

migratePasswords()
  .catch(() => {
    console.error(
      "No se pudo completar la migración de contraseñas"
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });