import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import type { Server } from 'node:http';
import express from 'express';
import { eq, inArray, sql } from 'drizzle-orm';
import app from '../../app';
import pool,{drizzleDb} from '../database/db';
import { rol,usuario,tipoEspacio,espacioDeportivo,horario,reserva,pago,bloqueo } from '../database/schema';
import { hashPassword } from '../utils/password';
import { crearPagoRouter } from '../routes/pago.routes';
import PagoService from '../services/pago.service';
import type { OrdenWebpay,PasarelaPago,ResultadoWebpay } from '../services/webpay.service';
import { errorHandler } from '../middlewares/error.middleware';

class WebpayFalso implements PasarelaPago {
  ordenes = new Map<string,ResultadoWebpay>();
  confirmaciones = 0;
  falloCreacion = false;
  resultado: 'ok'|'rechazo'|'monto'|'error' = 'ok';
  validarConfiguracion() {}
  async crear(orden: OrdenWebpay) {
    if(this.falloCreacion) throw new Error('Timeout simulado');
    const token = randomBytes(32).toString('hex');
    this.ordenes.set(token,{...orden,status:'INITIALIZED'});
    return { token,url:'https://webpay3gint.transbank.cl/webpayserver/initTransaction' };
  }
  async consultar(token:string) { const r=this.ordenes.get(token);assert.ok(r);return r; }
  async confirmar(token:string) {
    this.confirmaciones++;
    if(this.resultado==='error') throw new Error('Timeout simulado');
    const actual=await this.consultar(token);
    const r = {...actual,status:this.resultado==='rechazo'?'FAILED':'AUTHORIZED',response_code:this.resultado==='rechazo'?-1:0,amount:this.resultado==='monto'?1:actual.amount};
    this.ordenes.set(token,r);return r;
  }
}
const falso = new WebpayFalso();
let server: Server|undefined,base:string,a:string,b:string,admin:string;
let fixture: { tipo:number; espacios:number[]; usuarios:number[]; hs:Record<string,number>; rs:Record<string,number> }|undefined;
function datos(){assert.ok(fixture);return fixture;}
function ruta(n:string){return `/api/pagos/reservas/${datos().rs[n]}`;}
function cancelar(n:string){return `/api/reservas/${datos().rs[n]}/cancelar`;}
type RespuestaPago={ id_pago:number; id_reserva:number; monto:number; estado:string; token_ws:string; url_pago:string; token?:string; session_id?:string };
let normal:RespuestaPago;
async function request<T=unknown>(method:string,path:string,token?:string,body?:object){
 const headers:Record<string,string>={};if(token) headers.Authorization=`Bearer ${token}`;if(body!==undefined)headers['Content-Type']='application/json';
 const res=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 return {status:res.status,body:await res.json() as T};
}
async function login(correo:string,contrasena:string){const r=await request<{token:string}>('POST','/api/auth/login',undefined,{correo,contrasena});assert.equal(r.status,200);assert.ok(r.body.token);return r.body.token;}
async function iniciar(n:string){const r=await request<RespuestaPago>('POST',ruta(n),a);assert.equal(r.status,201);assert.equal(r.body.estado,'Pendiente');assert.ok(r.body.token_ws);return r.body;}
async function retorno(p:RespuestaPago,aborto=false){return request<{estado:string}>('GET',`/api/pagos/retorno?${aborto?'TBK_TOKEN':'token_ws'}=${encodeURIComponent(p.token_ws)}`);}

before(async()=>{
 if(process.env.RUN_DB_WRITE_TESTS!=='1'||process.env.NODE_ENV==='production')throw new Error('Solo ejecutar pruebas en desarrollo local con RUN_DB_WRITE_TESTS=1');
 const email=process.env.ADMIN_EMAIL,passwordAdmin=process.env.ADMIN_PASSWORD;assert.ok(email);assert.ok(passwordAdmin);
 const marca=randomBytes(8).toString('hex'),password=randomBytes(24).toString('hex'),hash=await hashPassword(password);
 const correos=['a','b'].map(x=>`test-hu15-${x}-${marca}@example.invalid`);
 const {rows}=await pool.query<{futura:string;pasada:string}>(`SELECT ((clock_timestamp() AT TIME ZONE 'America/Santiago')::date+2)::text AS futura, ((clock_timestamp() AT TIME ZONE 'America/Santiago')::date-2)::text AS pasada`);
 fixture=await drizzleDb.transaction(async tx=>{
   const [role]=await tx.select().from(rol).where(eq(rol.nombre,'Usuario')).limit(1);assert.ok(role);
   const users=await tx.insert(usuario).values(correos.map(correo=>({nombre:'Prueba',apellido:'HU15',correo,contrasena:hash,id_rol:role.id_rol,estado:'Activo'}))).returning();
   const [tipo]=await tx.insert(tipoEspacio).values({nombre:`TEST-HU15-${marca}`}).returning();
   const espacios=await tx.insert(espacioDeportivo).values([5000,0].map((precio,i)=>({id_tipo:tipo.id_tipo,nombre:`TEST-HU15-${marca}-${i}`,precio,estado:'Habilitado'}))).returning();
   const hs:Record<string,number>={},rs:Record<string,number>={};
   const nombres=['normal','rechazo','monto','error','carrera','incierto','abortado','cancelada','pasada','gratis','destino','concurrenciaCancelacion'];
   for(let i=0;i<nombres.length;i++){
     const n=nombres[i];const [h]=await tx.insert(horario).values({id_espacio:espacios[n==='gratis'?1:0].id_espacio,fecha:n==='pasada'?rows[0].pasada:rows[0].futura,hora_inicio:`${String(6+i).padStart(2,'0')}:00:00`,hora_fin:`${String(7+i).padStart(2,'0')}:00:00`,estado:'Habilitado'}).returning();hs[n]=h.id_horario;
     if(n==='destino')continue;
     const [r]=await tx.insert(reserva).values({id_usuario:users[0].id_usuario,id_horario:h.id_horario,estado:n==='cancelada'?'Cancelada':'Activa',fecha_creacion:sql`now()`}).returning();rs[n]=r.id_reserva;
   }
   return {tipo:tipo.id_tipo,espacios:espacios.map(e=>e.id_espacio),usuarios:users.map(u=>u.id_usuario),hs,rs};
 });
 const testApp=express();testApp.use(express.json());testApp.use('/api/pagos',crearPagoRouter(new PagoService(falso)));testApp.use(app);testApp.use(errorHandler);
 server=testApp.listen(0,'127.0.0.1');await once(server,'listening');const addr=server.address();assert.ok(addr&&typeof addr!=='string');base=`http://127.0.0.1:${addr.port}`;
 a=await login(correos[0],password);b=await login(correos[1],password);admin=await login(email,passwordAdmin);
});

test('Inicio requiere JWT',async()=>{assert.equal((await request('POST',ruta('normal'))).status,401);});
test('No permite pagar una reserva ajena',async()=>{assert.equal((await request('POST',ruta('normal'),b)).status,404);});
test('No admite monto enviado por cliente',async()=>{assert.equal((await request('POST',ruta('normal'),a,{monto:1})).status,400);});
test('Rechaza identificador inválido',async()=>{assert.equal((await request('POST','/api/pagos/reservas/abc',a)).status,400);});
test('Rechaza reserva cancelada',async()=>{assert.equal((await request('POST',ruta('cancelada'),a)).status,409);});
test('Rechaza reserva pasada',async()=>{assert.equal((await request('POST',ruta('pasada'),a)).status,409);});
test('No cobra reservas gratuitas',async()=>{assert.equal((await request('POST',ruta('gratis'),a)).status,409);});
test('Crea pago con precio del servidor',async()=>{normal=await iniciar('normal');assert.equal(normal.monto,5000);assert.equal(normal.id_reserva,datos().rs.normal);});
test('Rechaza segundo intento pendiente',async()=>{assert.equal((await request('POST',ruta('normal'),a)).status,409);});
test('Listado propio no revela tokens ni sesión',async()=>{const r=await request<RespuestaPago[]>('GET',ruta('normal'),a);assert.equal(r.status,200);assert.equal(r.body.length,1);assert.equal(r.body[0].id_pago,normal.id_pago);assert.equal(r.body[0].token,undefined);assert.equal(r.body[0].token_ws,undefined);assert.equal(r.body[0].session_id,undefined);});
test('Listado ajeno y reconciliación ajena rechazados',async()=>{assert.equal((await request('GET',ruta('normal'),b)).status,404);assert.equal((await request('POST',`/api/pagos/${normal.id_pago}/reconciliar`,b)).status,404);});
test('Protege cancelación propia pendiente',async()=>{assert.equal((await request('PATCH',cancelar('normal'),a)).status,409);});
test('Protege cancelación administrativa pendiente',async()=>{assert.equal((await request('PATCH',`/api/reservas/admin/${datos().rs.normal}/cancelar`,admin)).status,409);});
test('Protege reprogramación administrativa pendiente',async()=>{assert.equal((await request('PATCH',`/api/reservas/admin/${datos().rs.normal}`,admin,{id_horario:datos().hs.destino})).status,409);});
test('Retorno verifica y aprueba pago, reintento concurrente no duplica confirmación',async()=>{const antes=falso.confirmaciones;const rs=await Promise.all([retorno(normal),retorno(normal)]);for(const r of rs){assert.equal(r.status,200);assert.equal(r.body.estado,'Aprobado');}assert.equal(falso.confirmaciones,antes+1);const [p]=await drizzleDb.select().from(pago).where(eq(pago.id_pago,normal.id_pago));assert.equal(p.estado,'Aprobado');assert.ok(p.fecha_confirmacion);});
test('Pago aprobado no puede repetirse ni cancelarse sin revisión',async()=>{assert.equal((await request('POST',ruta('normal'),a)).status,409);assert.equal((await request('PATCH',cancelar('normal'),a)).status,409);});
test('Rechazo verificado permite otro intento',async()=>{const p=await iniciar('rechazo');falso.resultado='rechazo';try{assert.equal((await retorno(p)).body.estado,'Rechazado');}finally{falso.resultado='ok';}assert.equal((await request('POST',ruta('rechazo'),a)).status,201);});
test('Monto discrepante queda EnRevision',async()=>{const p=await iniciar('monto');falso.resultado='monto';try{assert.equal((await retorno(p)).body.estado,'EnRevision');}finally{falso.resultado='ok';}assert.equal((await request('POST',ruta('monto'),a)).status,409);});
test('Timeout de confirmación queda EnRevision y no autoriza segundo pago',async()=>{const p=await iniciar('error');falso.resultado='error';try{assert.equal((await retorno(p)).body.estado,'EnRevision');}finally{falso.resultado='ok';}assert.equal((await request('POST',ruta('error'),a)).status,409);});
test('Creación incierta persiste y bloquea reintento',async()=>{falso.falloCreacion=true;try{const r=await request<RespuestaPago>('POST',ruta('incierto'),a);assert.equal(r.status,202);assert.equal(r.body.estado,'EnRevision');}finally{falso.falloCreacion=false;}assert.equal((await request('POST',ruta('incierto'),a)).status,409);});
test('Aborto no confirma ni libera por datos del navegador',async()=>{const p=await iniciar('abortado');const antes=falso.confirmaciones;assert.equal((await retorno(p,true)).body.estado,'Pendiente');assert.equal(falso.confirmaciones,antes);const r=await request<RespuestaPago>('POST',`/api/pagos/${p.id_pago}/reconciliar`,a);assert.equal(r.status,200);assert.equal(r.body.estado,'Pendiente');});
test('Rechaza token desconocido',async()=>{assert.equal((await request('GET','/api/pagos/retorno?token_ws=desconocido')).status,404);});
test('Rechaza retorno ambiguo',async()=>{assert.equal((await request('GET','/api/pagos/retorno?token_ws=a&TBK_TOKEN=b')).status,400);});
test('Dos inicios concurrentes producen un solo intento vigente',async()=>{const rs=await Promise.all([request('POST',ruta('carrera'),a),request('POST',ruta('carrera'),a)]);assert.deepEqual(rs.map(r=>r.status).sort((a,b)=>a-b),[201,409]);const rows=await drizzleDb.select().from(pago).where(eq(pago.id_reserva,datos().rs.carrera));assert.equal(rows.length,1);});
test('Inicio y cancelación concurrentes no dejan pago pendiente sobre reserva cancelada',async()=>{const [p,c]=await Promise.all([request('POST',ruta('concurrenciaCancelacion'),a),request('PATCH',cancelar('concurrenciaCancelacion'),a)]);assert.ok((p.status===201&&c.status===409)||(p.status===409&&c.status===200));const [r]=await drizzleDb.select().from(reserva).where(eq(reserva.id_reserva,datos().rs.concurrenciaCancelacion));assert.equal(r.estado,p.status===201?'Activa':'Cancelada');});

after(async()=>{
 try{if(server){const s=server;await new Promise<void>((resolve,reject)=>{s.close(e=>e?reject(e):resolve());s.closeAllConnections();});}}
 finally{try{if(fixture){const f=fixture;await drizzleDb.transaction(async tx=>{const ids=Object.values(f.hs);await tx.delete(pago).where(inArray(pago.id_reserva,Object.values(f.rs)));await tx.delete(reserva).where(inArray(reserva.id_horario,ids));await tx.delete(bloqueo).where(inArray(bloqueo.id_horario,ids));await tx.delete(horario).where(inArray(horario.id_horario,ids));await tx.delete(espacioDeportivo).where(inArray(espacioDeportivo.id_espacio,f.espacios));await tx.delete(tipoEspacio).where(eq(tipoEspacio.id_tipo,f.tipo));await tx.delete(usuario).where(inArray(usuario.id_usuario,f.usuarios));});}}finally{await pool.end();}}
});
