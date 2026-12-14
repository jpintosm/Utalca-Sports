ALTER TABLE "espacio_deportivo" ADD CONSTRAINT "espacio_estado_check" CHECK ("espacio_deportivo"."estado" IN ('Habilitado', 'Deshabilitado'));--> statement-breakpoint
ALTER TABLE "espacio_deportivo" ADD CONSTRAINT "espacio_precio_check" CHECK ("espacio_deportivo"."precio" >= 0 AND "espacio_deportivo"."precio" <> 'NaN'::numeric);--> statement-breakpoint
ALTER TABLE "horario" ADD CONSTRAINT "horario_estado_check" CHECK ("horario"."estado" IN ('Habilitado', 'Deshabilitado'));--> statement-breakpoint
ALTER TABLE "horario" ADD CONSTRAINT "horario_horas_check" CHECK ("horario"."hora_inicio" < "horario"."hora_fin");--> statement-breakpoint
ALTER TABLE "reserva" ADD CONSTRAINT "reserva_estado_check" CHECK ("reserva"."estado" IN ('Activa', 'Cancelada', 'Finalizada'));--> statement-breakpoint
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_estado_check" CHECK ("usuario"."estado" IN ('Activo', 'Inactivo'));