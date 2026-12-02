import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Server } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";

import app from "../../app";
import pool from "../database/db";
import { getJwtSecret } from "../config/env";

let server: Server | undefined;
let baseUrl: string;

let adminEmail: string;
let adminPassword: string;

// =====================================
// CONFIGURACIÓN DE PRUEBAS
// =====================================

before(async () => {
  getJwtSecret();

  adminEmail = process.env.ADMIN_EMAIL ?? "";
  adminPassword = process.env.ADMIN_PASSWORD ?? "";

  if (!adminEmail || !adminPassword) {
    throw new Error(
      "Credenciales de prueba no configuradas"
    );
  }

  server = app.listen(0, "127.0.0.1");

  await once(server, "listening");

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error(
      "No se pudo iniciar el servidor de pruebas"
    );
  }

  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  try {
    if (server) {
      const activeServer = server;

      await new Promise<void>((resolve, reject) => {
        activeServer.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    }
  } finally {
    await pool.end();
  }
});

// =====================================
// FUNCIÓN AUXILIAR
// =====================================

async function login(body: object) {
  return fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
}

// =====================================
// PRUEBA 1: LOGIN CORRECTO
// =====================================

test("Permite iniciar sesión con credenciales válidas", async () => {
  const response = await login({
    correo: adminEmail,
    contrasena: adminPassword,
  });

  assert.equal(response.status, 200);

  const data = await response.json() as {
    token: string;
    usuario: {
      correo: string;
      rol: string;
    };
  };

  assert.ok(
    typeof data.token === "string" &&
    data.token.length > 0
  );

  assert.equal(data.usuario.correo, adminEmail);
  assert.equal(data.usuario.rol, "Administrador");

  assert.ok(!("contrasena" in data.usuario));
});

// =====================================
// PRUEBA 2: CONTRASEÑA INCORRECTA
// =====================================

test("Rechaza una contraseña incorrecta", async () => {
  const response = await login({
    correo: adminEmail,
    contrasena: randomBytes(24).toString("hex"),
  });

  assert.equal(response.status, 401);
});

// =====================================
// PRUEBA 3: USUARIO INEXISTENTE
// =====================================

test("Rechaza un usuario inexistente", async () => {
  const response = await login({
    correo: `test-${randomBytes(8).toString("hex")}@example.invalid`,
    contrasena: "clave-de-prueba",
  });

  assert.equal(response.status, 401);
});

// =====================================
// PRUEBA 4: CORREO INVÁLIDO
// =====================================

test("Rechaza un correo con formato inválido", async () => {
  const response = await login({
    correo: "correo-invalido",
    contrasena: "clave-de-prueba",
  });

  assert.equal(response.status, 400);
});

// =====================================
// PRUEBA 5: CONTRASEÑA AUSENTE
// =====================================

test("Rechaza solicitudes sin contraseña", async () => {
  const response = await login({
    correo: adminEmail,
  });

  assert.equal(response.status, 400);
});

// =====================================
// PRUEBA 6: TOKEN VÁLIDO
// =====================================

test("Permite acceder a rutas con un token válido", async () => {
  const loginResponse = await login({
    correo: adminEmail,
    contrasena: adminPassword,
  });

  assert.equal(loginResponse.status, 200);

  const data = await loginResponse.json() as {
    token: string;
  };

  const response = await fetch(
    `${baseUrl}/api/espacios`,
    {
      headers: {
        Authorization: `Bearer ${data.token}`,
      },
      signal: AbortSignal.timeout(10000),
    }
  );

  assert.equal(response.status, 200);
});

// =====================================
// PRUEBA 7: TOKEN AUSENTE
// =====================================

test("Rechaza el acceso sin token", async () => {
  const response = await fetch(
    `${baseUrl}/api/espacios`,
    {
      signal: AbortSignal.timeout(10000),
    }
  );

  assert.equal(response.status, 401);
});

// =====================================
// PRUEBA 8: TOKEN INVÁLIDO
// =====================================

test("Rechaza un token inválido", async () => {
  const response = await fetch(
    `${baseUrl}/api/espacios`,
    {
      headers: {
        Authorization: "Bearer token-invalido",
      },
      signal: AbortSignal.timeout(10000),
    }
  );

  assert.equal(response.status, 401);
});