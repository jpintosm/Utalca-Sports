export const normalizar = (s:string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const deportes = [{nombre:'Fútbol',clave:'futbol',icono:'⚽'},{nombre:'Tenis',clave:'tenis',icono:'🎾'},{nombre:'Básquet',clave:'basquet',icono:'🏀'},{nombre:'Gimnasio',clave:'gimnasio',icono:'🏋'}];
export function deporteDe(tipo:string,nombre=''){const valor=normalizar(`${tipo} ${nombre}`);return deportes.find(d=>valor.includes(d.clave)||(d.clave==='basquet'&&valor.includes('basket'))||(d.clave==='gimnasio'&&valor.includes('gym')));}
