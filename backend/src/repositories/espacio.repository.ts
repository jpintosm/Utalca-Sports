
import { and, eq } from "drizzle-orm";

import {
  drizzleDb,
  type DbTransaction,
} from "../database/db";

import {
  espacioDeportivo,
  tipoEspacio,
} from "../database/schema";

import {
  EspacioDeportivoDetalle,
} from "../models/espacio";

class EspacioRepository {

  // =====================================
  // CONSULTAR ESTADO DEL ESPACIO
  // =====================================

  async findEstadoForShare(
    idEspacio: number,
    tx: DbTransaction
  ): Promise<string | undefined> {

    const result = await tx
      .select({
        estado: espacioDeportivo.estado,
      })
      .from(espacioDeportivo)
      .where(
        eq(
          espacioDeportivo.id_espacio,
          idEspacio
        )
      )
      .for("share");

    return result[0]?.estado;
  }

  // =====================================
  // OBTENER ESPACIOS DEPORTIVOS
  // =====================================

  async findAll(
    incluirDeshabilitados = false
  ): Promise<EspacioDeportivoDetalle[]> {

    const result = await drizzleDb
      .select({
        id_espacio: espacioDeportivo.id_espacio,
        id_tipo: espacioDeportivo.id_tipo,
        tipo: tipoEspacio.nombre,
        nombre: espacioDeportivo.nombre,
        ubicacion: espacioDeportivo.ubicacion,
        descripcion: espacioDeportivo.descripcion,
        precio: espacioDeportivo.precio,
        estado: espacioDeportivo.estado,
      })

      .from(espacioDeportivo)

      .innerJoin(
        tipoEspacio,
        eq(
          espacioDeportivo.id_tipo,
          tipoEspacio.id_tipo
        )
      )

      .where(
        incluirDeshabilitados
          ? undefined
          : eq(
              espacioDeportivo.estado,
              "Habilitado"
            )
      )

      .orderBy(
        espacioDeportivo.id_espacio
      );

    return result;
  }

  // =====================================
  // BUSCAR ESPACIO POR ID
  // =====================================

  async findById(
    idEspacio: string | number,
    incluirDeshabilitados = true
  ): Promise<EspacioDeportivoDetalle | undefined> {

    const result = await drizzleDb
      .select({
        id_espacio: espacioDeportivo.id_espacio,
        id_tipo: espacioDeportivo.id_tipo,
        tipo: tipoEspacio.nombre,
        nombre: espacioDeportivo.nombre,
        ubicacion: espacioDeportivo.ubicacion,
        descripcion: espacioDeportivo.descripcion,
        precio: espacioDeportivo.precio,
        estado: espacioDeportivo.estado,
      })

      .from(espacioDeportivo)

      .innerJoin(
        tipoEspacio,
        eq(
          espacioDeportivo.id_tipo,
          tipoEspacio.id_tipo
        )
      )

      .where(
        and(
          eq(
            espacioDeportivo.id_espacio,
            Number(idEspacio)
          ),

          incluirDeshabilitados
            ? undefined
            : eq(
                espacioDeportivo.estado,
                "Habilitado"
              )
        )
      )

      .limit(1);

    return result[0];
  }
}

export default EspacioRepository;
