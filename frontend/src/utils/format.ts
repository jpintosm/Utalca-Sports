export const dinero = (valor:number|null) => valor === null ? 'Sin precio informado' : new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(valor);
export const fechaLocal = (fecha:string) => fecha.split('-').reverse().join('/');
export const hora = (valor:string) => valor.slice(0,5);
export function hoyChile(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santiago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value).join('-');}
