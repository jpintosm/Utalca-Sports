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
import type { Horario, DisponibilidadHorario } from "../models/horario";

let server: Server | undefined;
let baseUrl: string;
let admin: string;
let user: string;
let fixture: { idTipo: number; idUsuario: number; espacios: number[]; ids: Record<string, number>; fecha: string; pasada: string } | undefined;
function datos() { assert.ok(fixture); return fixture; }
function ruta(id = datos().espacios[0]) { return `/api/espacios/${id}/horarios`; }
function editar(nombre: string, id = datos().espacios[0]) { return `${ruta(id)}/${datos().ids[nombre]}`; }
function cuerpo(inicio = "16:00", fin = "17:00") { return { fecha: datos().fecha, hora_inicio: inicio, hora_fin: fin }; }
async function request<T = unknown>(method: string, path: string, token?: string, body?: object) {
  const headers: Record<string, string> = {};
  if (token !== undefined) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json() as T };
}
async function login(correo: string, contrasena: string) {
  const result = await request<{ token: string }>("POST", "/api/auth/login", undefined, { correo, contrasena });
  assert.equal(result.status, 200); assert.ok(result.body.token); return result.body.token;
}
async function disponibilidad(idHorario: number) {
  const result = await request<DisponibilidadHorario[]>("GET", `/api/espacios/${datos().espacios[0]}/disponibilidad?fecha=${datos().fecha}`, user);
  assert.equal(result.status, 200); assert.ok(Array.isArray(result.body));
  const fila = result.body.find(h => h.id_horario === idHorario); assert.ok(fila); return fila;
}
async function leer(id: number) {
  const [fila] = await drizzleDb.select().from(horario).where(eq(horario.id_horario, id));
  assert.ok(fila); return fila;
}

before(async () => {
  if (process.env.RUN_DB_WRITE_TESTS !== "1" || process.env.NODE_ENV === "production") throw new Error("Solo ejecutar en desarrollo con RUN_DB_WRITE_TESTS=1");
  const adminEmail = process.env.ADMIN_EMAIL, adminPassword = process.env.ADMIN_PASSWORD;
  assert.ok(adminEmail); assert.ok(adminPassword);
  const marca = randomBytes(8).toString("hex"), correo = `test-hu1112-${marca}@example.invalid`, password = randomBytes(24).toString("hex");
  const hash = await hashPassword(password);
  const fechas = await pool.query<{ futura: string; pasada: string }>(`SELECT ((clock_timestamp() AT TIME ZONE 'America/Santiago')::date + 2)::text AS futura, ((clock_timestamp() AT TIME ZONE 'America/Santiago')::date - 2)::text AS pasada`);
  const { futura, pasada } = fechas.rows[0];
  fixture = await drizzleDb.transaction(async tx => {
    const [r] = await tx.select().from(rol).where(eq(rol.nombre, "Usuario")).limit(1); assert.ok(r);
    const [u] = await tx.insert(usuario).values({ nombre: "Usuario", apellido: "Prueba HU1112", correo, contrasena: hash, id_rol: r.id_rol, estado: "Activo" }).returning();
    const [t] = await tx.insert(tipoEspacio).values({ nombre: `TEST-HU1112-${marca}` }).returning();
    const espacios = await tx.insert(espacioDeportivo).values(["A", "B"].map(letra => ({ id_tipo: t.id_tipo, nombre: `TEST-HU1112-${letra}-${marca}`, precio: 0, estado: "Habilitado" }))).returning();
    const ids: Record<string, number> = {};
    const escenarios = [
      ["base", "08:00:00", "09:00:00", futura],
      ["editable", "10:00:00", "11:00:00", futura],
      ["activa", "12:00:00", "13:00:00", futura],
      ["historial", "13:00:00", "14:00:00", futura],
      ["bloqueado", "14:00:00", "15:00:00", futura],
      ["pasado", "15:00:00", "16:00:00", pasada],
    ];
    for (const [nombre, inicio, fin, fecha] of escenarios) {
      const [h] = await tx.insert(horario).values({ id_espacio: espacios[0].id_espacio, fecha, hora_inicio: inicio, hora_fin: fin, estado: "Habilitado" }).returning();
      ids[nombre] = h.id_horario;
    }
    await tx.insert(reserva).values([
      { id_usuario: u.id_usuario, id_horario: ids.activa, estado: "Activa", fecha_creacion: sql`CURRENT_TIMESTAMP` },
      { id_usuario: u.id_usuario, id_horario: ids.historial, estado: "Cancelada", fecha_creacion: sql`CURRENT_TIMESTAMP` },
    ]);
    await tx.insert(bloqueo).values({ id_horario: ids.bloqueado, motivo: "Prueba", fecha_creacion: sql`CURRENT_TIMESTAMP` });
    return { idTipo: t.id_tipo, idUsuario: u.id_usuario, espacios: espacios.map(e => e.id_espacio), ids, fecha: futura, pasada };
  });
  server = app.listen(0, "127.0.0.1"); await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address !== "string"); baseUrl = `http://127.0.0.1:${address.port}`;
  admin = await login(adminEmail, adminPassword); user = await login(correo, password);
});

// 1-4: autorización.
for (const metodo of ["POST", "PATCH"] as const) {
  test(`${metodo}: exige autenticación`, async () => {
    const result = await request(metodo, metodo === "POST" ? ruta() : editar("editable"), undefined, cuerpo());
    assert.equal(result.status, 401);
  });
  test(`${metodo}: impide modificaciones a usuarios normales`, async () => {
    const result = await request(metodo, metodo === "POST" ? ruta() : editar("editable"), user, cuerpo());
    assert.equal(result.status, 403);
  });
}
// 5-11: validación.
const invalidos: Array<[string, () => object]> = [
  ["fecha inexistente", () => ({ ...cuerpo(), fecha: "2026-02-30" })],
  ["fecha pasada", () => ({ ...cuerpo(), fecha: datos().pasada })],
  ["horas invertidas", () => cuerpo("17:00", "16:00")],
  ["horas iguales", () => cuerpo("16:00", "16:00")],
  ["hora inválida", () => cuerpo("25:00", "26:00")],
  ["estado inválido", () => ({ ...cuerpo(), estado: "Activo" })],
  ["campos inesperados", () => ({ ...cuerpo(), id_espacio: datos().espacios[1] })],
];
for (const [nombre, body] of invalidos) {
  test(`Rechaza ${nombre}`, async () => { assert.equal((await request("POST", ruta(), admin, body())).status, 400); });
}
// 12-16: creación y restricciones.
test("Retorna 404 si el espacio no existe", async () => {
  const id = 2147483647;
  assert.equal((await drizzleDb.select().from(espacioDeportivo).where(eq(espacioDeportivo.id_espacio, id))).length, 0);
  assert.equal((await request("POST", ruta(id), admin, cuerpo())).status, 404);
});
test("Crea horario y lo refleja como disponible", async () => {
  const result = await request<Horario>("POST", ruta(), admin, cuerpo());
  assert.equal(result.status, 201); assert.equal(result.body.estado, "Habilitado");
  assert.equal(result.body.hora_inicio, "16:00:00"); assert.equal(result.body.id_espacio, datos().espacios[0]);
  assert.equal((await disponibilidad(result.body.id_horario)).disponible, true);
});
test("Rechaza duplicados", async () => { assert.equal((await request("POST", ruta(), admin, cuerpo("08:00", "09:00"))).status, 409); });
test("Rechaza superposición parcial", async () => { assert.equal((await request("POST", ruta(), admin, cuerpo("08:30", "09:30"))).status, 409); });
test("Permite horarios consecutivos", async () => { assert.equal((await request("POST", ruta(), admin, cuerpo("09:00", "10:00"))).status, 201); });
// 17-23: actualización y protección del historial.
test("Rechaza identificador inválido en edición", async () => { assert.equal((await request("PATCH", `${ruta()}/abc`, admin, { estado: "Deshabilitado" })).status, 400); });
test("Rechaza horario asociado a otro espacio", async () => { assert.equal((await request("PATCH", editar("editable", datos().espacios[1]), admin, { estado: "Deshabilitado" })).status, 404); });
test("Rechaza edición con intervalo inválido", async () => { assert.equal((await request("PATCH", editar("editable"), admin, { hora_fin: "09:00" })).status, 400); });
test("Rechaza superposición al editar sin modificar el registro", async () => {
  assert.equal((await request("PATCH", editar("editable"), admin, { hora_inicio: "08:30", hora_fin: "09:30" })).status, 409);
  assert.equal((await leer(datos().ids.editable)).hora_inicio, "10:00:00");
});
test("Edita un horario libre y actualiza su disponibilidad", async () => {
  const result = await request<Horario>("PATCH", editar("editable"), admin, { hora_inicio: "11:00", hora_fin: "12:00" });
  assert.equal(result.status, 200); assert.equal(result.body.hora_inicio, "11:00:00");
  assert.equal((await disponibilidad(datos().ids.editable)).disponibilidad, "Disponible");
});
test("Deshabilita y habilita horario sin alterar relaciones", async () => {
  assert.equal((await request("PATCH", editar("editable"), admin, { estado: "Deshabilitado" })).status, 200);
  assert.equal((await disponibilidad(datos().ids.editable)).disponibilidad, "Deshabilitado");
  assert.equal((await request("PATCH", editar("editable"), admin, { estado: "Habilitado" })).status, 200);
  assert.equal((await disponibilidad(datos().ids.editable)).disponible, true);
});
test("Impide editar horario con reserva activa", async () => {
  assert.equal((await request("PATCH", editar("activa"), admin, { estado: "Deshabilitado" })).status, 409);
  assert.equal((await leer(datos().ids.activa)).estado, "Habilitado");
});
// 24-27: bloqueo, historial, pasado y concurrencia.
test("Conserva los intervalos de reservas históricas", async () => {
  assert.equal((await request("PATCH", editar("historial"), admin, { hora_inicio: "13:10" })).status, 409);
  assert.equal((await leer(datos().ids.historial)).hora_inicio, "13:00:00");
});
test("Impide editar horario bloqueado", async () => { assert.equal((await request("PATCH", editar("bloqueado"), admin, { estado: "Deshabilitado" })).status, 409); });
test("Impide editar horario pasado", async () => { assert.equal((await request("PATCH", editar("pasado"), admin, { fecha: datos().fecha })).status, 409); });
test("Impide dos creaciones concurrentes superpuestas", async () => {
  const resultados = await Promise.all([request("POST", ruta(), admin, cuerpo("18:00", "19:00")), request("POST", ruta(), admin, cuerpo("18:30", "19:30"))]);
  assert.deepEqual(resultados.map(r => r.status).sort((a, b) => a - b), [201, 409]);
});

after(async () => {
  try {
    if (server) { const s = server; await new Promise<void>((resolve, reject) => { s.close(error => error ? reject(error) : resolve()); s.closeAllConnections(); }); }
  } finally {
    try {
      if (fixture) {
        const f = fixture;
        await drizzleDb.transaction(async tx => {
          const horarios = await tx.select({ id: horario.id_horario }).from(horario).where(inArray(horario.id_espacio, f.espacios));
          const ids = horarios.map(h => h.id);
          if (ids.length) {
            await tx.delete(reserva).where(inArray(reserva.id_horario, ids));
            await tx.delete(bloqueo).where(inArray(bloqueo.id_horario, ids));
            await tx.delete(horario).where(inArray(horario.id_horario, ids));
          }
          await tx.delete(espacioDeportivo).where(inArray(espacioDeportivo.id_espacio, f.espacios));
          await tx.delete(tipoEspacio).where(eq(tipoEspacio.id_tipo, f.idTipo));
          await tx.delete(usuario).where(eq(usuario.id_usuario, f.idUsuario));
        });
      }
    } finally { await pool.end(); }
  }
});
