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
import type { Reserva, ReservaDetalle } from "../models/reserva";
import type { DisponibilidadHorario } from "../models/horario";

let server: Server | undefined;
let baseUrl: string;
let admin: string, a: string, b: string, c: string;
let fixture: { tipo: number; usuarios: number[]; espacios: number[]; horarios: Record<string, number>; reservas: Record<string, number>; fecha: string } | undefined;
function datos() { assert.ok(fixture); return fixture; }
function h(nombre: string) { const id = datos().horarios[nombre]; assert.ok(id); return id; }
function r(nombre: string) { const id = datos().reservas[nombre]; assert.ok(id); return id; }
function ruta(nombre: string, sufijo = "") { return `/api/reservas/admin/${r(nombre)}${sufijo}`; }
async function request<T = unknown>(method: string, path: string, token?: string, body?: object) {
  const headers: Record<string, string> = {};
  if (token !== undefined) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json() as T };
}
async function login(correo: string, contrasena: string) {
  const result = await request<{token: string}>("POST", "/api/auth/login", undefined, {correo, contrasena});
  assert.equal(result.status, 200); assert.ok(result.body.token); return result.body.token;
}
async function leer(nombre: string) {
  const [fila] = await drizzleDb.select().from(reserva).where(eq(reserva.id_reserva, r(nombre)));
  assert.ok(fila); return fila;
}
async function disponibilidad(nombre: string) {
  const result = await request<DisponibilidadHorario[]>("GET", `/api/espacios/${datos().espacios[0]}/disponibilidad?fecha=${datos().fecha}`, a);
  assert.equal(result.status, 200); const fila = result.body.find(x => x.id_horario === h(nombre)); assert.ok(fila); return fila;
}

before(async () => {
  if (process.env.RUN_DB_WRITE_TESTS !== "1" || process.env.NODE_ENV === "production") throw new Error("Solo ejecutar en desarrollo con RUN_DB_WRITE_TESTS=1");
  const email = process.env.ADMIN_EMAIL, passwordAdmin = process.env.ADMIN_PASSWORD;
  assert.ok(email); assert.ok(passwordAdmin);
  const marca = randomBytes(8).toString("hex"), password = randomBytes(24).toString("hex");
  const hash = await hashPassword(password);
  const correos = ["a", "b", "c"].map(x => `test-hu1418-${x}-${marca}@example.invalid`);
  const fechas = await pool.query<{ futura: string; pasada: string }>(`SELECT ((clock_timestamp() AT TIME ZONE 'America/Santiago')::date + 2)::text AS futura, ((clock_timestamp() AT TIME ZONE 'America/Santiago')::date - 2)::text AS pasada`);
  const { futura, pasada } = fechas.rows[0];
  fixture = await drizzleDb.transaction(async tx => {
    const [role] = await tx.select().from(rol).where(eq(rol.nombre, "Usuario")).limit(1); assert.ok(role);
    const usuarios = await tx.insert(usuario).values(correos.map((correo, i) => ({ nombre: `Usuario ${i}`, apellido: "Prueba HU1418", correo, contrasena: hash, id_rol: role.id_rol, estado: "Activo" }))).returning();
    const [tipo] = await tx.insert(tipoEspacio).values({ nombre: `TEST-HU1418-${marca}` }).returning();
    const espacios = await tx.insert(espacioDeportivo).values(["A", "B", "C"].map((x, i) => ({ id_tipo: tipo.id_tipo, nombre: `TEST-HU1418-${x}-${marca}`, precio: 0, estado: i === 2 ? "Deshabilitado" : "Habilitado" }))).returning();
    const hs: Record<string, number> = {}, rs: Record<string, number> = {};
    // Horarios adyacentes, sin solapamientos. Cada caso usa datos propios.
    const casos: Array<[string, number, number, string, string, number?, string?]> = [
      ["mover", 0, 6, futura, "Habilitado", 0, "Activa"], ["libre", 0, 7, futura, "Habilitado"],
      ["ocupado", 0, 8, futura, "Habilitado", 1, "Activa"], ["bloqueado", 0, 9, futura, "Habilitado"],
      ["deshabilitado", 0, 10, futura, "Deshabilitado"], ["rechazo", 0, 11, futura, "Habilitado", 0, "Activa"],
      ["cancelar", 0, 12, futura, "Habilitado", 1, "Activa"], ["cancelada", 0, 13, futura, "Habilitado", 0, "Cancelada"],
      ["finalizada", 0, 6, pasada, "Habilitado", 0, "Finalizada"], ["finalizar", 0, 7, pasada, "Habilitado", 0, "Activa"],
      ["pasado", 0, 8, pasada, "Habilitado"], ["otro", 1, 6, futura, "Habilitado"],
      ["espacioInactivo", 2, 6, futura, "Habilitado", 0, "Activa"], ["destinoInactivo", 2, 7, futura, "Habilitado"],
      ["raceA", 0, 14, futura, "Habilitado", 0, "Activa"], ["raceB", 0, 15, futura, "Habilitado", 1, "Activa"],
      ["raceDestino", 0, 16, futura, "Habilitado"], ["raceCancel", 0, 17, futura, "Habilitado", 0, "Activa"],
      ["raceCancelDestino", 0, 18, futura, "Habilitado"], ["raceCrear", 0, 19, futura, "Habilitado", 0, "Activa"],
      ["raceCrearDestino", 0, 20, futura, "Habilitado"], ["canceladaAjena", 0, 9, pasada, "Habilitado", 1, "Cancelada"],
    ];
    for (const [nombre, espacio, hora, fecha, estado, propietario, estadoR] of casos) {
      const [slot] = await tx.insert(horario).values({ id_espacio: espacios[espacio].id_espacio, fecha, hora_inicio: `${String(hora).padStart(2,"0")}:00:00`, hora_fin: `${String(hora+1).padStart(2,"0")}:00:00`, estado }).returning();
      hs[nombre] = slot.id_horario;
      if (propietario !== undefined && estadoR !== undefined) {
        const [row] = await tx.insert(reserva).values({ id_usuario: usuarios[propietario].id_usuario, id_horario: slot.id_horario, estado: estadoR, fecha_creacion: sql`CURRENT_TIMESTAMP` }).returning();
        rs[nombre] = row.id_reserva;
      }
    }
    await tx.insert(bloqueo).values({ id_horario: hs.bloqueado, motivo: "Prueba", fecha_creacion: sql`CURRENT_TIMESTAMP` });
    return { tipo: tipo.id_tipo, usuarios: usuarios.map(x => x.id_usuario), espacios: espacios.map(x => x.id_espacio), horarios: hs, reservas: rs, fecha: futura };
  });
  server = app.listen(0, "127.0.0.1"); await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address !== "string"); baseUrl = `http://127.0.0.1:${address.port}`;
  admin = await login(email, passwordAdmin); a = await login(correos[0], password); b = await login(correos[1], password); c = await login(correos[2], password);
});

// Autenticación y autorización: nueve pruebas.
for (const [method, path] of [["GET", () => "/api/reservas/admin"], ["PATCH", () => ruta("rechazo")], ["PATCH", () => ruta("rechazo", "/cancelar")], ["PATCH", () => ruta("finalizar", "/finalizar")]] as const) {
  test(`${method} administración exige token: ${path.toString()}`, async () => { assert.equal((await request(method, path())).status, 401); });
  test(`${method} administración rechaza usuario normal: ${path.toString()}`, async () => { assert.equal((await request(method, path(), a)).status, 403); });
}
test("Historial exige autenticación", async () => { assert.equal((await request("GET", "/api/reservas/historial")).status, 401); });

test("Administrador consulta reservas de distintos usuarios con datos de usuario y espacio", async () => {
  const result = await request<Array<ReservaDetalle & { nombre_usuario: string; apellido_usuario: string; id_espacio: number }>>("GET", "/api/reservas/admin", admin);
  assert.equal(result.status, 200); assert.ok(Array.isArray(result.body));
  for (const nombre of ["mover", "ocupado"]) {
    const fila = result.body.find(x => x.id_reserva === r(nombre)); assert.ok(fila); assert.ok(fila.nombre_usuario); assert.ok(fila.apellido_usuario); assert.ok(fila.nombre_espacio); assert.equal(fila.id_espacio, datos().espacios[0]);
    assert.ok(!("contrasena" in fila));
  }
});
test("Filtro administrativo por estado", async () => {
  for (const estado of ["Activa", "Cancelada", "Finalizada"]) {
    const result = await request<ReservaDetalle[]>("GET", `/api/reservas/admin?estado=${estado}`, admin);
    assert.equal(result.status, 200); assert.ok(result.body.length > 0); assert.ok(result.body.every(x => x.estado === estado));
  }
});
test("Rechaza filtro administrativo inválido", async () => { assert.equal((await request("GET", "/api/reservas/admin?estado=Activo", admin)).status, 400); });
test("Historial propio contiene solo estados terminales y orden descendente", async () => {
  const result = await request<ReservaDetalle[]>("GET", `/api/reservas/historial?id_usuario=${datos().usuarios[1]}`, a);
  assert.equal(result.status, 200); assert.deepEqual(result.body.map(x => x.id_reserva), [r("cancelada"), r("finalizada")]);
  assert.ok(result.body.every(x => x.id_usuario === datos().usuarios[0] && x.nombre_espacio && x.hora_inicio && x.hora_fin));
});
test("Historial vacío", async () => { const result = await request("GET", "/api/reservas/historial", c); assert.equal(result.status, 200); assert.deepEqual(result.body, []); });

test("Rechaza ID de reserva inválido", async () => { assert.equal((await request("PATCH", "/api/reservas/admin/abc", admin, {id_horario: h("libre")})).status, 400); });
test("Rechaza cuerpo de reprogramación inválido o intento de cambiar propietario", async () => {
  for (const body of [{}, {id_horario: "1"}, {id_horario: 0}, {id_horario: h("libre"), id_usuario: datos().usuarios[1]}]) assert.equal((await request("PATCH", ruta("rechazo"), admin, body)).status, 400);
});
test("Reserva inexistente retorna 404", async () => { assert.equal((await request("PATCH", "/api/reservas/admin/2147483647", admin, {id_horario: h("libre")})).status, 404); });
test("Horario inexistente retorna 404 sin modificar reserva", async () => { assert.equal((await request("PATCH", ruta("rechazo"), admin, {id_horario: 2147483647})).status, 404); assert.equal((await leer("rechazo")).id_horario, h("rechazo")); });
for (const destino of ["ocupado", "bloqueado", "deshabilitado", "pasado", "otro", "rechazo"]) {
  test(`Rechaza destino ${destino} y conserva reserva original`, async () => {
    assert.equal((await request("PATCH", ruta("rechazo"), admin, {id_horario: h(destino)})).status, 409);
    assert.equal((await leer("rechazo")).id_horario, h("rechazo"));
  });
}
test("Rechaza destino en espacio deshabilitado", async () => { assert.equal((await request("PATCH", ruta("espacioInactivo"), admin, {id_horario: h("destinoInactivo")})).status, 409); });
test("Rechaza reprogramar reserva cancelada", async () => { assert.equal((await request("PATCH", ruta("cancelada"), admin, {id_horario: h("libre")})).status, 409); });
test("Rechaza reprogramar reserva cuyo horario empezó", async () => { assert.equal((await request("PATCH", ruta("finalizar"), admin, {id_horario: h("libre")})).status, 409); });
test("Reprograma y libera origen sin cambiar propietario ni ID", async () => {
  const antes = await leer("mover");
  const result = await request<Reserva>("PATCH", ruta("mover"), admin, {id_horario: h("libre")});
  assert.equal(result.status, 200); assert.equal(result.body.id_reserva, antes.id_reserva); assert.equal(result.body.id_usuario, antes.id_usuario); assert.equal(result.body.fecha_creacion, antes.fecha_creacion); assert.equal(result.body.id_horario, h("libre"));
  assert.equal((await disponibilidad("mover")).disponible, true); assert.equal((await disponibilidad("libre")).disponibilidad, "Reservado");
});
test("Administrador cancela reserva ajena y usuario conserva historial", async () => {
  const result = await request<Reserva>("PATCH", ruta("cancelar", "/cancelar"), admin); assert.equal(result.status, 200); assert.equal(result.body.estado, "Cancelada");
  assert.equal((await disponibilidad("cancelar")).disponible, true);
  const historial = await request<ReservaDetalle[]>("GET", "/api/reservas/historial", b); assert.equal(historial.status, 200); assert.ok(historial.body.some(x => x.id_reserva === r("cancelar") && x.estado === "Cancelada"));
});
test("Rechaza cancelación administrativa repetida", async () => { assert.equal((await request("PATCH", ruta("cancelar", "/cancelar"), admin)).status, 409); });
test("Rechaza cancelar reserva finalizada", async () => { assert.equal((await request("PATCH", ruta("finalizada", "/cancelar"), admin)).status, 409); });
test("Rechaza finalizar antes del término", async () => { assert.equal((await request("PATCH", ruta("rechazo", "/finalizar"), admin)).status, 409); });
test("Finaliza reserva terminada y la incorpora al historial", async () => {
  const result = await request<Reserva>("PATCH", ruta("finalizar", "/finalizar"), admin); assert.equal(result.status, 200); assert.equal(result.body.estado, "Finalizada");
  const historial = await request<ReservaDetalle[]>("GET", "/api/reservas/historial", a); assert.equal(historial.status, 200); assert.ok(historial.body.some(x => x.id_reserva === r("finalizar") && x.estado === "Finalizada"));
  const activas = await request<ReservaDetalle[]>("GET", "/api/reservas/mias", a); assert.equal(activas.status, 200); assert.ok(!activas.body.some(x => x.id_reserva === r("finalizar")));
});
test("Dos reprogramaciones a un mismo destino solo permiten una", async () => {
  const results = await Promise.all(["raceA", "raceB"].map(x => request("PATCH", ruta(x), admin, {id_horario: h("raceDestino")})));
  assert.deepEqual(results.map(x => x.status).sort((x,y) => x-y), [200,409]);
  for (const [i, nombre] of ["raceA", "raceB"].entries()) assert.equal((await leer(nombre)).id_horario, results[i].status === 200 ? h("raceDestino") : h(nombre));
});
test("Reprogramación y creación concurrentes conservan exclusividad", async () => {
  const results = await Promise.all([request("PATCH", ruta("raceCrear"), admin, {id_horario: h("raceCrearDestino")}), request("POST", "/api/reservas", b, {id_horario: h("raceCrearDestino")})]);
  assert.ok((results[0].status === 200 && results[1].status === 409) || (results[0].status === 409 && results[1].status === 201));
  assert.equal((await leer("raceCrear")).id_horario, results[0].status === 200 ? h("raceCrearDestino") : h("raceCrear"));
});
test("Reprogramación y cancelación propia simultáneas conservan consistencia", async () => {
  const [move, cancel] = await Promise.all([request("PATCH", ruta("raceCancel"), admin, {id_horario: h("raceCancelDestino")}), request("PATCH", `/api/reservas/${r("raceCancel")}/cancelar`, a)]);
  assert.ok([200,409].includes(move.status)); assert.ok([200,409].includes(cancel.status)); assert.ok(move.status === 200 || cancel.status === 200);
  const fila = await leer("raceCancel"); assert.equal(fila.id_horario, move.status === 200 ? h("raceCancelDestino") : h("raceCancel")); assert.equal(fila.estado, cancel.status === 200 ? "Cancelada" : "Activa");
});

after(async () => {
  try {
    if (server) { const s = server; await new Promise<void>((resolve, reject) => { s.close(error => error ? reject(error) : resolve()); s.closeAllConnections(); }); }
  } finally {
    try {
      if (fixture) { const f = fixture; await drizzleDb.transaction(async tx => {
        const ids = Object.values(f.horarios);
        await tx.delete(reserva).where(inArray(reserva.id_horario, ids));
        await tx.delete(bloqueo).where(inArray(bloqueo.id_horario, ids));
        await tx.delete(horario).where(inArray(horario.id_horario, ids));
        await tx.delete(espacioDeportivo).where(inArray(espacioDeportivo.id_espacio, f.espacios));
        await tx.delete(tipoEspacio).where(eq(tipoEspacio.id_tipo, f.tipo));
        await tx.delete(usuario).where(inArray(usuario.id_usuario, f.usuarios));
      }); }
    } finally { await pool.end(); }
  }
});
