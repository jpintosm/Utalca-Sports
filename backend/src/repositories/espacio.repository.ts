import { and, eq } from "drizzle-orm";
import { drizzleDb, type DbTransaction } from "../database/db";
import { espacioDeportivo, tipoEspacio } from "../database/schema";
import type { EspacioDeportivoDetalle } from "../models/espacio";

export type NuevoEspacio = Omit<typeof espacioDeportivo.$inferInsert, "id_espacio">;
export type CambiosEspacio = Partial<NuevoEspacio>;
type Consulta = Pick<typeof drizzleDb, "select">;

const campos = {
  id_espacio: espacioDeportivo.id_espacio,
  id_tipo: espacioDeportivo.id_tipo,
  tipo: tipoEspacio.nombre,
  nombre: espacioDeportivo.nombre,
  ubicacion: espacioDeportivo.ubicacion,
  descripcion: espacioDeportivo.descripcion,
  precio: espacioDeportivo.precio,
  estado: espacioDeportivo.estado,
};

class EspacioRepository {
  async findEstadoForShare(idEspacio: number, tx: DbTransaction): Promise<string | undefined> {
    const result = await tx.select({ estado: espacioDeportivo.estado })
      .from(espacioDeportivo)
      .where(eq(espacioDeportivo.id_espacio, idEspacio)).for("share");
    return result[0]?.estado;
  }

  async findAll(incluirDeshabilitados = false): Promise<EspacioDeportivoDetalle[]> {
    return await drizzleDb.select(campos).from(espacioDeportivo)
      .innerJoin(tipoEspacio, eq(espacioDeportivo.id_tipo, tipoEspacio.id_tipo))
      .where(incluirDeshabilitados ? undefined : eq(espacioDeportivo.estado, "Habilitado"))
      .orderBy(espacioDeportivo.id_espacio);
  }

  async findById(idEspacio: string | number, incluirDeshabilitados = true,
    db: Consulta = drizzleDb): Promise<EspacioDeportivoDetalle | undefined> {
    const result = await db.select(campos).from(espacioDeportivo)
      .innerJoin(tipoEspacio, eq(espacioDeportivo.id_tipo, tipoEspacio.id_tipo))
      .where(and(eq(espacioDeportivo.id_espacio, Number(idEspacio)),
        incluirDeshabilitados ? undefined : eq(espacioDeportivo.estado, "Habilitado")))
      .limit(1);
    return result[0];
  }

  async findTipos() {
    return await drizzleDb.select().from(tipoEspacio)
      .orderBy(tipoEspacio.nombre, tipoEspacio.id_tipo);
  }

  async existeTipo(idTipo: number, tx: DbTransaction): Promise<boolean> {
    const result = await tx.select({ id_tipo: tipoEspacio.id_tipo })
      .from(tipoEspacio).where(eq(tipoEspacio.id_tipo, idTipo)).for("key share");
    return result.length > 0;
  }

  async create(datos: NuevoEspacio, tx: DbTransaction) {
    const [fila] = await tx.insert(espacioDeportivo).values(datos).returning();
    return fila;
  }

  async update(id: number, cambios: CambiosEspacio, tx: DbTransaction) {
    const [fila] = await tx.update(espacioDeportivo).set(cambios)
      .where(eq(espacioDeportivo.id_espacio, id)).returning();
    return fila;
  }
}

export default EspacioRepository;
