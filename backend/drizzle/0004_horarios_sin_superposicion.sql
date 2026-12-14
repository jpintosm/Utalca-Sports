
-- =====================================
-- EXTENSION PARA RESTRICCIONES GIST
-- =====================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

--> statement-breakpoint

-- =====================================
-- IMPEDIR HORARIOS SUPERPUESTOS
-- =====================================

ALTER TABLE "horario"
ADD CONSTRAINT "horario_sin_solapamiento"
EXCLUDE USING gist (
    "id_espacio" WITH =,
    tsrange(
        "fecha" + "hora_inicio",
        "fecha" + "hora_fin",
        '[)'
    ) WITH &&
);

