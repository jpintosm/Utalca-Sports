import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Sesion } from '../types/api';
import { login as loginApi } from '../services/authApi';
import { readSession, saveSession, clearSession, expiresAt, SESSION_EXPIRED } from '../services/session';
interface AuthValue { session: Sesion | null; iniciar: (correo: string, contrasena: string) => Promise<void>; salir: () => void }
const Context = createContext<AuthValue | null>(null);
export function AuthProvider({children}: {children: ReactNode}) {
  const [session,setSession] = useState<Sesion | null>(readSession);
  useEffect(() => {
    const expired = () => {clearSession(); setSession(null);};
    window.addEventListener(SESSION_EXPIRED,expired);
    const timer = session ? window.setTimeout(expired, Math.max(0, expiresAt(session.token)-Date.now())) : undefined;
    return () => {window.removeEventListener(SESSION_EXPIRED,expired); if(timer !== undefined) window.clearTimeout(timer);};
  },[session]);
  async function iniciar(correo:string,contrasena:string) {const s = await loginApi(correo,contrasena); if(!s.token || !s.usuario || !['Usuario','Administrador'].includes(s.usuario.rol) || expiresAt(s.token) <= Date.now()) throw new Error('La sesión recibida no es válida.'); saveSession(s); setSession(s);}
  function salir(){clearSession();setSession(null);}
  return <Context.Provider value={{session,iniciar,salir}}>{children}</Context.Provider>;
}
export function useAuth(){ const value = useContext(Context); if(!value) throw new Error('AuthProvider requerido'); return value; }
