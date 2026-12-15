import type { ReactNode } from 'react';
export function Loading(){return <div className="text-center py-5" role="status"><span className="spinner-border text-success me-2" aria-hidden="true"/> Cargando información…</div>;}
export function ErrorMessage({message,retry}: {message:string;retry?:()=>void}){return <div className="alert alert-danger" role="alert">{message}{retry&&<button className="btn btn-sm btn-outline-danger ms-3" onClick={retry}>Reintentar</button>}</div>;}
export function Empty({children}: {children:ReactNode}){return <div className="empty-state p-4 text-center text-secondary border rounded-3">{children}</div>;}
export function Status({value}: {value:string}){const color=['Disponible','Habilitado','Activa','Aprobado'].includes(value)?'success':['Cancelada','Deshabilitado','Reservado','Bloqueado'].includes(value)?'danger':'secondary';return <span className={`badge text-bg-${color}`}>{value}</span>;}
