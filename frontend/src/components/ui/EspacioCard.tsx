import { Link } from 'react-router-dom';
import type { Espacio } from '../../types/api';
import { dinero } from '../../utils/format';
import { deporteDe } from '../../utils/deportes';
import { Status } from './Feedback';
export default function EspacioCard({espacio}: {espacio:Espacio}){return <article className="card h-100 shadow-sm border-0"><div className="space-cover"><span className="small text-uppercase fw-semibold">{espacio.tipo}</span><span className="cover-symbol" aria-hidden="true">{deporteDe(espacio.tipo,espacio.nombre)?.icono || '◉'}</span></div><div className="card-body d-flex flex-column"><div className="d-flex flex-wrap align-items-center justify-content-between gap-2"><h2 className="h5 mb-0">{espacio.nombre}</h2><Status value={espacio.estado}/></div><p className="text-secondary mt-2 mb-1">{espacio.ubicacion || 'Ubicación no informada'}</p><p className="card-text flex-grow-1">{espacio.descripcion || 'Consulta los horarios de este espacio.'}</p><p className="fw-bold mb-3">{dinero(espacio.precio)}</p><Link className="btn btn-primary" to={`/espacios/${espacio.id_espacio}`}>Ver horarios</Link></div></article>;}
