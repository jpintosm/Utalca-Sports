export interface Usuario { id_usuario: number; nombre: string; apellido: string; correo: string; rol: 'Usuario' | 'Administrador' }
export interface Sesion { token: string; usuario: Usuario }
export interface Espacio { id_espacio: number; id_tipo: number; nombre: string; tipo: string; ubicacion: string | null; descripcion: string | null; precio: number | null; estado: string }
export interface Horario { id_horario: number; id_espacio: number; fecha: string; hora_inicio: string; hora_fin: string; estado: string }
export interface Disponibilidad extends Horario { disponible: boolean; disponibilidad: string }
export interface Reserva { id_reserva: number; id_usuario: number; id_horario: number; estado: string; fecha_creacion: string }
export interface ReservaDetalle extends Reserva { nombre_espacio: string; ubicacion: string | null; fecha: string; hora_inicio: string; hora_fin: string }
