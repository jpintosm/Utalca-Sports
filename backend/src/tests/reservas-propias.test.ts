import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Server } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { eq, inArray, sql } from "drizzle-orm";
import app from "../../app";
import pool, { drizzleDb } from "../database/db";
import { hashPassword } from "../utils/password";
import { getJwtSecret } from "../config/env";
import { rol, usuario, tipoEspacio, espacioDeportivo, horario, reserva, bloqueo } from "../database/schema";
import type { Reserva, ReservaDetalle } from "../models/reserva";

let server: Server | undefined;
let baseUrl: string;
let tokenA: string, tokenB: string, tokenC: string, adminToken: string, tokenRolInvalido: string;
const casos = ["normal", "liberacion", "cancelada", "finalizada", "ajena", "pasada", "concurrente", "deshabilitada", "carrera"] as const;
type Caso = typeof casos[number];
type RegistroPrueba = { idReserva: number; idHorario: number; fecha: string };
type Fixture = { idTipo: number; idEspacio: number; usuarios: number[]; registros: Map<Caso, RegistroPrueba> };
let fixture: Fixture | undefined;

function datos(): Fixture {
  assert.ok(fixture, "Datos de prueba no inicializados");
  return fixture;
}
function registro(caso: Caso): RegistroPrueba {
  const item = datos().registros.get(caso);
  assert.ok(item);
  return item;
}
async function request<T = unknown>(metodo: "GET" | "POST" | "PATCH", ruta: string, token?: string, body?: object) {
  const headers: Record<string, string> = {};
  if (token !== undefined) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${baseUrl}${ruta}`, {
    method: metodo, headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, body: await response.json() as T };
}
async function login(correo: string, contrasena: string): Promise<string> {
  const r = await request<{ token: string }>("POST", "/api/auth/login", undefined, { correo, contrasena });
  assert.equal(r.status, 200);
  assert.ok(r.body.token);
  return r.body.token;
}
const rutaReserva = (id: number | string) => `/api/reservas/${id}`;
const rutaCancelar = (id: number | string) => `${rutaReserva(id)}/cancelar`;
async function consultarEstado(idReserva: number): Promise<string> {
  const [r] = await drizzleDb.select({ estado: reserva.estado }).from(reserva).where(eq(reserva.id_reserva, idReserva));
  assert.ok(r);
  return r.estado;
}
async function consultarDisponibilidad(caso: Caso) {
  const item = registro(caso);
  const r = await request<Array<{ id_horario: number; disponible: boolean; disponibilidad: string }>>(
    "GET", `/api/espacios/${datos().idEspacio}/disponibilidad?fecha=${item.fecha}`, tokenA);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body));
  const fila = r.body.find(x => x.id_horario === item.idHorario);
  assert.ok(fila);
  return fila;
}
async function reservasDelHorario(idHorario: number) {
  return drizzleDb.select().from(reserva).where(eq(reserva.id_horario, idHorario));
}

// Datos de prueba independientes; ejecutar solo en desarrollo local.
before(async () => {
  if (process.env.RUN_DB_WRITE_TESTS !== "1" || process.env.NODE_ENV === "production") {
    throw new Error("Estas pruebas requieren una base local de desarrollo y RUN_DB_WRITE_TESTS=1");
  }
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  assert.ok(adminEmail);
  assert.ok(adminPassword);
  const marca = randomBytes(8).toString("hex");
  const password = randomBytes(24).toString("hex");
  const passwordHash = await hashPassword(password);
  const correos = ["a", "b", "c"].map(x => `hu0607-${x}-${marca}@example.invalid`);
  fixture = await drizzleDb.transaction(async tx => {
    const [rolUsuario] = await tx.select().from(rol).where(eq(rol.nombre, "Usuario")).limit(1);
    assert.ok(rolUsuario);
    const usuariosPrueba: number[] = [];
    for (const correo of correos) {
      const [u] = await tx.insert(usuario).values({ nombre: "Usuario", apellido: "Prueba HU0607", correo, contrasena: passwordHash, id_rol: rolUsuario.id_rol, estado: "Activo" }).returning();
      usuariosPrueba.push(u.id_usuario);
    }
    const [tipo] = await tx.insert(tipoEspacio).values({ nombre: `TEST-HU0607-${marca}` }).returning();
    const [espacio] = await tx.insert(espacioDeportivo).values({ id_tipo: tipo.id_tipo, nombre: `Espacio TEST-HU0607-${marca}`, ubicacion: "Campus Talca", descripcion: "Espacio temporal", precio: 5000, estado: "Habilitado" }).returning();
    const registros = new Map<Caso, RegistroPrueba>();
    for (let i = 0; i < casos.length; i++) {
      const caso = casos[i];
      const inicio = String(9 + i).padStart(2, "0");
      const fin = String(10 + i).padStart(2, "0");
      const fecha = caso === "pasada"
        ? sql<string>`(CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date - 2`
        : sql<string>`(CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date + 2`;
      const [h] = await tx.insert(horario).values({ id_espacio: espacio.id_espacio, fecha, hora_inicio: `${inicio}:00:00`, hora_fin: `${fin}:00:00`, estado: caso === "deshabilitada" ? "Deshabilitado" : "Habilitado" }).returning();
      const estado = caso === "cancelada" ? "Cancelada" : caso === "finalizada" ? "Finalizada" : "Activa";
      const [r] = await tx.insert(reserva).values({ id_usuario: caso === "ajena" ? usuariosPrueba[1] : usuariosPrueba[0], id_horario: h.id_horario, estado, fecha_creacion: sql`CURRENT_TIMESTAMP` }).returning();
      registros.set(caso, { idReserva: r.id_reserva, idHorario: h.id_horario, fecha: h.fecha });
    }
    return { idTipo: tipo.id_tipo, idEspacio: espacio.id_espacio, usuarios: usuariosPrueba, registros };
  });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  baseUrl = `http://127.0.0.1:${address.port}`;
  tokenA = await login(correos[0], password);
  tokenB = await login(correos[1], password);
  tokenC = await login(correos[2], password);
  adminToken = await login(adminEmail, adminPassword);
  tokenRolInvalido = jwt.sign({ userId: datos().usuarios[0], role: "RolDePrueba" }, getJwtSecret(), { algorithm: "HS256", expiresIn: "5m" });
});

// 1-7: Listado, detalle y propiedad.
test("Lista únicamente reservas activas propias y ordenadas", async () => {
  const r = await request<ReservaDetalle[]>("GET", "/api/reservas/mias", tokenA);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body));
  const esperadas: Caso[] = ["pasada", "normal", "liberacion", "concurrente", "deshabilitada", "carrera"];
  assert.deepEqual(r.body.map(x => x.id_reserva), esperadas.map(x => registro(x).idReserva));
  for (const x of r.body) {
    assert.equal(x.id_usuario, datos().usuarios[0]);
    assert.equal(x.estado, "Activa");
    assert.ok(x.nombre_espacio && x.fecha && x.hora_inicio && x.hora_fin);
  }
  const intento = await request<ReservaDetalle[]>("GET", `/api/reservas/mias?id_usuario=${datos().usuarios[1]}`, tokenA);
  assert.equal(intento.status, 200);
  assert.deepEqual(intento.body, r.body);
});
test("Retorna un arreglo vacío si el usuario no tiene reservas activas", async () => {
  const r = await request("GET", "/api/reservas/mias", tokenC);
  assert.equal(r.status, 200); assert.deepEqual(r.body, []);
});
test("Permite consultar una reserva activa propia", async () => {
  const r = await request<Reserva>("GET", rutaReserva(registro("normal").idReserva), tokenA);
  assert.equal(r.status, 200); assert.equal(r.body.id_reserva, registro("normal").idReserva);
  assert.equal(r.body.id_usuario, datos().usuarios[0]); assert.equal(r.body.estado, "Activa");
});
test("Permite consultar una reserva propia cancelada", async () => {
  const r = await request<Reserva>("GET", rutaReserva(registro("cancelada").idReserva), tokenA);
  assert.equal(r.status, 200); assert.equal(r.body.estado, "Cancelada");
});
test("Impide consultar reservas de otros usuarios", async () => {
  const r = await request("GET", rutaReserva(registro("ajena").idReserva), tokenA);
  assert.equal(r.status, 404); assert.deepEqual(r.body, { message: "Reserva no encontrada" });
});
test("Impide cancelar reservas de otros usuarios", async () => {
  const id = registro("ajena").idReserva;
  const r = await request("PATCH", rutaCancelar(id), tokenA, { id_usuario: datos().usuarios[1] });
  assert.equal(r.status, 404); assert.deepEqual(r.body, { message: "Reserva no encontrada" });
  assert.equal(await consultarEstado(id), "Activa");
});
test("Los endpoints de reservas propias no permiten al administrador acceder a reservas ajenas", async () => {
  const id = registro("normal").idReserva;
  assert.equal((await request("GET", rutaReserva(id), adminToken)).status, 404);
  assert.equal((await request("PATCH", rutaCancelar(id), adminToken)).status, 404);
  assert.equal(await consultarEstado(id), "Activa");
});

// 8-9: Reserva inexistente.
for (const metodo of ["GET", "PATCH"] as const) {
  test(`${metodo}: retorna 404 para una reserva inexistente`, async () => {
    const id = 2147483647;
    assert.equal((await drizzleDb.select().from(reserva).where(eq(reserva.id_reserva, id))).length, 0);
    const r = await request(metodo, metodo === "GET" ? rutaReserva(id) : rutaCancelar(id), tokenA);
    assert.equal(r.status, 404); assert.deepEqual(r.body, { message: "Reserva no encontrada" });
  });
}

// 10-21: Identificadores inválidos.
for (const id of ["abc", "-1", "0", "1.5", "1e3", "2147483648"]) {
  for (const metodo of ["GET", "PATCH"] as const) {
    test(`${metodo}: rechaza el identificador inválido ${id}`, async () => {
      const r = await request(metodo, metodo === "GET" ? rutaReserva(id) : rutaCancelar(id), tokenA);
      assert.equal(r.status, 400); assert.deepEqual(r.body, { message: "El id de la reserva no es válido" });
    });
  }
}

// 22-30: Autenticación y autorización.
const operaciones = [
  { nombre: "Listado", metodo: "GET", ruta: () => "/api/reservas/mias" },
  { nombre: "Detalle", metodo: "GET", ruta: () => rutaReserva(registro("normal").idReserva) },
  { nombre: "Cancelación", metodo: "PATCH", ruta: () => rutaCancelar(registro("normal").idReserva) },
] as const;
for (const op of operaciones) {
  test(`${op.nombre}: rechaza solicitudes sin token`, async () => {
    assert.equal((await request(op.metodo, op.ruta())).status, 401);
  });
  test(`${op.nombre}: rechaza un token inválido`, async () => {
    assert.equal((await request(op.metodo, op.ruta(), "token-invalido")).status, 401);
  });
  test(`${op.nombre}: rechaza roles no autorizados`, async () => {
    assert.equal((await request(op.metodo, op.ruta(), tokenRolInvalido)).status, 403);
  });
}

// 31-33: Reglas de cancelación.
test("Impide cancelar una reserva previamente cancelada", async () => {
  const id = registro("cancelada").idReserva;
  assert.equal((await request("PATCH", rutaCancelar(id), tokenA)).status, 409);
  assert.equal(await consultarEstado(id), "Cancelada");
});
test("Impide cancelar una reserva finalizada", async () => {
  const id = registro("finalizada").idReserva;
  assert.equal((await request("PATCH", rutaCancelar(id), tokenA)).status, 409);
  assert.equal(await consultarEstado(id), "Finalizada");
});
test("Impide cancelar reservas cuyo horario ya comenzó", async () => {
  const id = registro("pasada").idReserva;
  const r = await request("PATCH", rutaCancelar(id), tokenA);
  assert.equal(r.status, 409); assert.deepEqual(r.body, { message: "No se puede cancelar una reserva cuyo horario ya comenzó" });
  assert.equal(await consultarEstado(id), "Activa");
});

// 34-37: Liberación y concurrencia.
test("Cancela una reserva, conserva el historial y permite reservar nuevamente", async () => {
  const item = registro("liberacion");
  const antes = await consultarDisponibilidad("liberacion");
  assert.equal(antes.disponible, false); assert.equal(antes.disponibilidad, "Reservado");
  const cancelacion = await request<Reserva>("PATCH", rutaCancelar(item.idReserva), tokenA);
  assert.equal(cancelacion.status, 200); assert.equal(cancelacion.body.estado, "Cancelada");
  assert.equal(await consultarEstado(item.idReserva), "Cancelada");
  const despues = await consultarDisponibilidad("liberacion");
  assert.equal(despues.disponible, true); assert.equal(despues.disponibilidad, "Disponible");
  const listado = await request<ReservaDetalle[]>("GET", "/api/reservas/mias", tokenA);
  assert.equal(listado.status, 200); assert.ok(Array.isArray(listado.body));
  assert.ok(!listado.body.some(x => x.id_reserva === item.idReserva));
  const nueva = await request<Reserva>("POST", "/api/reservas", tokenB, { id_horario: item.idHorario });
  assert.equal(nueva.status, 201); assert.equal(nueva.body.estado, "Activa"); assert.equal(nueva.body.id_usuario, datos().usuarios[1]);
  const filas = await reservasDelHorario(item.idHorario);
  assert.equal(filas.length, 2); assert.equal(filas.filter(x => x.estado === "Activa").length, 1);
  assert.equal(filas.filter(x => x.estado === "Cancelada").length, 1);
});
test("Permite una sola cancelación ante dos solicitudes simultáneas", async () => {
  const item = registro("concurrente");
  const resultados = await Promise.all([
    request("PATCH", rutaCancelar(item.idReserva), tokenA),
    request("PATCH", rutaCancelar(item.idReserva), tokenA),
  ]);
  assert.deepEqual(resultados.map(x => x.status).sort((a,b) => a-b), [200, 409]);
  assert.equal(await consultarEstado(item.idReserva), "Cancelada");
  assert.equal((await consultarDisponibilidad("concurrente")).disponible, true);
});
test("Cancelar una reserva no habilita un horario deshabilitado", async () => {
  const item = registro("deshabilitada");
  const r = await request<Reserva>("PATCH", rutaCancelar(item.idReserva), tokenA);
  assert.equal(r.status, 200); assert.equal(r.body.estado, "Cancelada");
  const d = await consultarDisponibilidad("deshabilitada");
  assert.equal(d.disponible, false); assert.equal(d.disponibilidad, "Deshabilitado");
  assert.equal((await request("POST", "/api/reservas", tokenB, { id_horario: item.idHorario })).status, 409);
});
test("Mantiene la integridad ante una cancelación y una nueva reserva simultáneas", async () => {
  const item = registro("carrera");
  const [cancelacion, nueva] = await Promise.all([
    request("PATCH", rutaCancelar(item.idReserva), tokenA),
    request("POST", "/api/reservas", tokenB, { id_horario: item.idHorario }),
  ]);
  assert.equal(cancelacion.status, 200); assert.ok([201, 409].includes(nueva.status));
  const filas = await reservasDelHorario(item.idHorario);
  const activas = filas.filter(x => x.estado === "Activa");
  const canceladas = filas.filter(x => x.estado === "Cancelada");
  assert.equal(canceladas.length, 1); assert.equal(activas.length, nueva.status === 201 ? 1 : 0);
  if (activas.length === 1) assert.equal(activas[0].id_usuario, datos().usuarios[1]);
});

// Eliminar exclusivamente los registros asociados a los datos temporales.
after(async () => {
  try {
    if (server) {
      const activeServer = server;
      await new Promise<void>((resolve, reject) => {
        activeServer.close(error => error ? reject(error) : resolve());
        activeServer.closeAllConnections();
      });
    }
  } finally {
    try {
      if (fixture) {
        const f = fixture;
        const ids = Array.from(f.registros.values()).map(x => x.idHorario);
        await drizzleDb.transaction(async tx => {
          await tx.delete(reserva).where(inArray(reserva.id_horario, ids));
          await tx.delete(bloqueo).where(inArray(bloqueo.id_horario, ids));
          await tx.delete(horario).where(inArray(horario.id_horario, ids));
          await tx.delete(espacioDeportivo).where(eq(espacioDeportivo.id_espacio, f.idEspacio));
          await tx.delete(tipoEspacio).where(eq(tipoEspacio.id_tipo, f.idTipo));
          await tx.delete(usuario).where(inArray(usuario.id_usuario, f.usuarios));
        });
      }
    } finally { await pool.end(); }
  }
});
