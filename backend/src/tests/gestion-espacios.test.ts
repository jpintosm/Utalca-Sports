import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import app from "../../app";
import pool, { drizzleDb } from "../database/db";
import { hashPassword } from "../utils/password";
import { rol, usuario, tipoEspacio, espacioDeportivo, horario, reserva, bloqueo } from "../database/schema";
import type { EspacioDeportivoDetalle } from "../models/espacio";

let server: Server | undefined;
let baseUrl: string;
let admin: string;
let user: string;
let fixture: { idTipo: number; idTipo2: number; idUsuario: number; idEspacio: number; ocupado: number; libre: number; idReserva: number; fecha: string } | undefined;
const marca = randomBytes(8).toString("hex");
function datos() { assert.ok(fixture); return fixture; }
const ruta = (id: string | number) => `/api/espacios/${id}`;
async function request<T = unknown>(method: string, path: string, token?: string, body?: object) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const r = await fetch(`${baseUrl}${path}`, { method, headers,
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  return { status: r.status, body: await r.json() as T };
}
async function login(correo: string, contrasena: string) {
  const r = await request<{ token: string }>("POST", "/api/auth/login", undefined, { correo, contrasena });
  assert.equal(r.status, 200); assert.ok(r.body.token); return r.body.token;
}
function nuevo() { return { id_tipo: datos().idTipo, nombre: `TEST-HU0810-${marca}`, ubicacion: "Campus Talca", descripcion: "Prueba", precio: 5000.50, estado: "Habilitado" }; }

before(async () => {
  if (process.env.RUN_DB_WRITE_TESTS !== "1" || process.env.NODE_ENV === "production") throw new Error("Usar exclusivamente la base local de desarrollo y RUN_DB_WRITE_TESTS=1");
  const email = process.env.ADMIN_EMAIL, pass = process.env.ADMIN_PASSWORD;
  assert.ok(email); assert.ok(pass);
  const correo = `hu0810-${marca}@example.invalid`;
  const password = randomBytes(24).toString("hex");
  const hash = await hashPassword(password);
  fixture = await drizzleDb.transaction(async tx => {
    const [r] = await tx.select().from(rol).where(eq(rol.nombre, "Usuario")).limit(1); assert.ok(r);
    const [u] = await tx.insert(usuario).values({ nombre: "Usuario", apellido: "TEST-HU0810", correo, contrasena: hash, id_rol: r.id_rol, estado: "Activo" }).returning();
    const [t1, t2] = await tx.insert(tipoEspacio).values([{ nombre: `TEST-HU0810-A-${marca}` }, { nombre: `TEST-HU0810-B-${marca}` }]).returning();
    const [e] = await tx.insert(espacioDeportivo).values({ id_tipo: t1.id_tipo, nombre: `Fixture-${marca}`, ubicacion: "Campus Talca", descripcion: "Original", precio: 1000, estado: "Habilitado" }).returning();
    const fecha = sql<string>`(CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date + 2`;
    const [h1, h2] = await tx.insert(horario).values([
      { id_espacio: e.id_espacio, fecha, hora_inicio: "09:00:00", hora_fin: "10:00:00", estado: "Habilitado" },
      { id_espacio: e.id_espacio, fecha, hora_inicio: "10:00:00", hora_fin: "11:00:00", estado: "Habilitado" },
    ]).returning();
    const [res] = await tx.insert(reserva).values({ id_usuario: u.id_usuario, id_horario: h1.id_horario, estado: "Activa", fecha_creacion: sql`CURRENT_TIMESTAMP` }).returning();
    return { idTipo: t1.id_tipo, idTipo2: t2.id_tipo, idUsuario: u.id_usuario, idEspacio: e.id_espacio, ocupado: h1.id_horario, libre: h2.id_horario, idReserva: res.id_reserva, fecha: h1.fecha };
  });
  server = app.listen(0, "127.0.0.1"); await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address !== "string"); baseUrl = `http://127.0.0.1:${address.port}`;
  admin = await login(email, pass); user = await login(correo, password);
});

// 1: catálogo de tipos
 test("Administrador consulta el catálogo de tipos", async () => {
  const r = await request<Array<{id_tipo: number}>>("GET", "/api/espacios/tipos", admin);
  assert.equal(r.status, 200); assert.ok(r.body.some(t => t.id_tipo === datos().idTipo));
});
// 2: creación y persistencia
 test("Administrador crea un espacio y puede consultarlo", async () => {
  const body = nuevo(); const r = await request<EspacioDeportivoDetalle>("POST", "/api/espacios", admin, body);
  assert.equal(r.status, 201); assert.ok(r.body.id_espacio > 0);
  for (const [key, value] of Object.entries(body)) assert.equal(r.body[key as keyof EspacioDeportivoDetalle], value);
  const detalle = await request<EspacioDeportivoDetalle>("GET", ruta(r.body.id_espacio), user);
  assert.equal(detalle.status, 200); assert.deepEqual(detalle.body, r.body);
});
// 3: valores por defecto
 test("Creación mínima aplica estado predeterminado y campos opcionales null", async () => {
  const r = await request<EspacioDeportivoDetalle>("POST", "/api/espacios", admin, { id_tipo: datos().idTipo, nombre: `Minimo-${marca}` });
  assert.equal(r.status, 201); assert.equal(r.body.estado, "Habilitado");
  assert.equal(r.body.precio, null); assert.equal(r.body.ubicacion, null); assert.equal(r.body.descripcion, null);
});
// 4 a 11: autenticación y autorización en cuatro operaciones
for (const op of [
  { method: "GET", path: () => "/api/espacios/tipos", body: () => undefined },
  { method: "POST", path: () => "/api/espacios", body: nuevo },
  { method: "PATCH", path: () => ruta(datos().idEspacio), body: () => ({ nombre: "No autorizado" }) },
  { method: "PATCH", path: () => `${ruta(datos().idEspacio)}/estado`, body: () => ({ estado: "Deshabilitado" }) },
]) {
  test(`${op.method} ${op.path.toString().includes("estado") ? "estado" : op.method === "PATCH" ? "edición" : op.method === "GET" ? "tipos" : "creación"}: requiere token`, async () => {
    assert.equal((await request(op.method, op.path(), undefined, op.body())).status, 401);
  });
  test(`${op.method} ${op.path.toString().includes("estado") ? "estado" : op.method === "PATCH" ? "edición" : op.method === "GET" ? "tipos" : "creación"}: exige administrador`, async () => {
    assert.equal((await request(op.method, op.path(), user, op.body())).status, 403);
  });
}
// 12 a 19: entradas inválidas
for (const [nombre, cambiar] of [
  ["nombre vacío", () => ({ nombre: "   " })],
  ["nombre largo", () => ({ nombre: "x".repeat(151) })],
  ["tipo inválido", () => ({ id_tipo: "1" })],
  ["tipo inexistente", () => ({ id_tipo: 2147483647 })],
  ["precio negativo", () => ({ precio: -1 })],
  ["precio con tres decimales", () => ({ precio: 1.123 })],
  ["estado inválido", () => ({ estado: "Activo" })],
  ["campo no permitido", () => ({ id_espacio: 123 })],
] as const) {
  test(`Creación rechaza ${nombre}`, async () => {
    if (nombre === "tipo inexistente") assert.equal((await drizzleDb.select().from(tipoEspacio).where(eq(tipoEspacio.id_tipo, 2147483647))).length, 0);
    const r = await request("POST", "/api/espacios", admin, { ...nuevo(), ...cambiar() }); assert.equal(r.status, 400);
  });
}
// 20: edición válida y preservación de relaciones
 test("Edición parcial conserva campos no enviados y relaciones", async () => {
  const d = datos();
  const r = await request<EspacioDeportivoDetalle>("PATCH", ruta(d.idEspacio), admin, { nombre: `Editado-${marca}`, id_tipo: d.idTipo2, precio: 0 });
  assert.equal(r.status, 200); assert.equal(r.body.id_espacio, d.idEspacio); assert.equal(r.body.id_tipo, d.idTipo2); assert.equal(r.body.precio, 0);
  assert.equal(r.body.ubicacion, "Campus Talca"); assert.equal(r.body.descripcion, "Original");
  const [h] = await drizzleDb.select().from(horario).where(eq(horario.id_horario, d.ocupado)); assert.equal(h.id_espacio, d.idEspacio);
  const [res] = await drizzleDb.select().from(reserva).where(eq(reserva.id_reserva, d.idReserva)); assert.equal(res.id_horario, d.ocupado); assert.equal(res.estado, "Activa");
});
// 21 a 25: errores de edición/estado
 test("Edición rechaza cuerpo vacío", async () => { assert.equal((await request("PATCH", ruta(datos().idEspacio), admin, {})).status, 400); });
 test("Edición rechaza identificador inválido", async () => { assert.equal((await request("PATCH", ruta("abc"), admin, { precio: 0 })).status, 400); });
 test("Edición retorna 404 para espacio inexistente", async () => {
  assert.equal((await drizzleDb.select().from(espacioDeportivo).where(eq(espacioDeportivo.id_espacio, 2147483647))).length, 0);
  assert.equal((await request("PATCH", ruta(2147483647), admin, { precio: 0 })).status, 404);
});
 test("Estado rechaza valores inválidos", async () => { assert.equal((await request("PATCH", `${ruta(datos().idEspacio)}/estado`, admin, { estado: "Inactivo" })).status, 400); });
 test("Estado rechaza campos adicionales", async () => { assert.equal((await request("PATCH", `${ruta(datos().idEspacio)}/estado`, admin, { estado: "Habilitado", precio: 0 })).status, 400); });
// 26: flujo de deshabilitación, disponibilidad y conservación
 test("Deshabilitar impide nuevas reservas y conserva las existentes; rehabilitar restablece disponibilidad", async () => {
  const d = datos(); const url = `${ruta(d.idEspacio)}/estado`;
  try {
    const off = await request<EspacioDeportivoDetalle>("PATCH", url, admin, { estado: "Deshabilitado" });
    assert.equal(off.status, 200); assert.equal(off.body.estado, "Deshabilitado");
    assert.equal((await request("GET", ruta(d.idEspacio), user)).status, 404);
    const disponibilidad = await request<Array<{id_horario: number; disponible: boolean; disponibilidad: string}>>("GET", `${ruta(d.idEspacio)}/disponibilidad?fecha=${d.fecha}`, admin);
    assert.equal(disponibilidad.status, 200); assert.equal(disponibilidad.body.length, 2);
    assert.ok(disponibilidad.body.every(h => h.disponibilidad === "Deshabilitado" && !h.disponible));
    assert.equal((await request("POST", "/api/reservas", user, { id_horario: d.libre })).status, 409);
    const [existente] = await drizzleDb.select().from(reserva).where(eq(reserva.id_reserva, d.idReserva)); assert.equal(existente.estado, "Activa");
    const on = await request<EspacioDeportivoDetalle>("PATCH", url, admin, { estado: "Habilitado" }); assert.equal(on.status, 200); assert.equal(on.body.estado, "Habilitado");
    const lista = await request<Array<{id_horario: number; disponibilidad: string}>>("GET", `${ruta(d.idEspacio)}/disponibilidad?fecha=${d.fecha}`, user);
    assert.equal(lista.status, 200); assert.equal(lista.body.find(h => h.id_horario === d.libre)?.disponibilidad, "Disponible");
    assert.equal(lista.body.find(h => h.id_horario === d.ocupado)?.disponibilidad, "Reservado");
  } finally {
    await drizzleDb.update(espacioDeportivo).set({ estado: "Habilitado" }).where(eq(espacioDeportivo.id_espacio, d.idEspacio));
  }
});

after(async () => {
  try {
    if (server) { const s = server; await new Promise<void>((resolve, reject) => { s.close(err => err ? reject(err) : resolve()); s.closeAllConnections(); }); }
  } finally {
    try {
      if (fixture) {
        const d = fixture;
        await drizzleDb.transaction(async tx => {
          const tipos = [d.idTipo, d.idTipo2];
          const espacios = await tx.select({id: espacioDeportivo.id_espacio}).from(espacioDeportivo).where(inArray(espacioDeportivo.id_tipo, tipos));
          const ids = espacios.map(e => e.id);
          if (ids.length) {
            const horarios = await tx.select({id: horario.id_horario}).from(horario).where(inArray(horario.id_espacio, ids));
            const hs = horarios.map(h => h.id);
            if (hs.length) {
              await tx.delete(reserva).where(inArray(reserva.id_horario, hs));
              await tx.delete(bloqueo).where(inArray(bloqueo.id_horario, hs));
              await tx.delete(horario).where(inArray(horario.id_horario, hs));
            }
            await tx.delete(espacioDeportivo).where(inArray(espacioDeportivo.id_espacio, ids));
          }
          await tx.delete(tipoEspacio).where(inArray(tipoEspacio.id_tipo, tipos));
          await tx.delete(usuario).where(eq(usuario.id_usuario, d.idUsuario));
        });
      }
    } finally { await pool.end(); }
  }
});
