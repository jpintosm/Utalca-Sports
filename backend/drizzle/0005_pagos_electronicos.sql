CREATE TABLE "pago" (
	"id_pago" serial PRIMARY KEY NOT NULL,
	"id_reserva" integer NOT NULL,
	"monto" integer NOT NULL,
	"moneda" varchar(3) DEFAULT 'CLP' NOT NULL,
	"estado" varchar(20) DEFAULT 'Iniciando' NOT NULL,
	"proveedor" varchar(30) DEFAULT 'WebpayIntegracion' NOT NULL,
	"orden_compra" varchar(26) NOT NULL,
	"session_id" varchar(61) NOT NULL,
	"token" varchar(128),
	"url_pago" text,
	"codigo_respuesta" integer,
	"fecha_creacion" timestamp with time zone DEFAULT now() NOT NULL,
	"fecha_actualizacion" timestamp with time zone DEFAULT now() NOT NULL,
	"fecha_confirmacion" timestamp with time zone,
	CONSTRAINT "pago_orden_compra_unique" UNIQUE("orden_compra"),
	CONSTRAINT "pago_token_unique" UNIQUE("token"),
	CONSTRAINT "pago_monto_check" CHECK ("pago"."monto" > 0),
	CONSTRAINT "pago_moneda_check" CHECK ("pago"."moneda" = 'CLP'),
	CONSTRAINT "pago_estado_check" CHECK ("pago"."estado" IN (
        'Iniciando',
        'Pendiente',
        'Aprobado',
        'Rechazado',
        'Anulado',
        'Expirado',
        'EnRevision'
      ))
);
--> statement-breakpoint
ALTER TABLE "pago" ADD CONSTRAINT "pago_id_reserva_reserva_id_reserva_fk" FOREIGN KEY ("id_reserva") REFERENCES "public"."reserva"("id_reserva") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pago_vigente_reserva_unique" ON "pago" USING btree ("id_reserva") WHERE "pago"."estado" IN (
          'Iniciando',
          'Pendiente',
          'Aprobado',
          'EnRevision'
        );