import express from "express";
import swaggerUi from "swagger-ui-express";

import authRoutes from "./src/routes/auth.routes";
import espacioRoutes from "./src/routes/espacio.routes";
import horarioRoutes from "./src/routes/horario.routes";
import reservaRoutes from "./src/routes/reserva.routes";
import gestionReservasRoutes from "./src/routes/gestion-reservas.routes";
import bloqueoRoutes from "./src/routes/bloqueo.routes";
import pagoRoutes from "./src/routes/pago.routes";

import { errorHandler } from "./src/middlewares/error.middleware";
import specs from "./src/swagger";

const app = express();
app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(specs));
app.use("/api/espacios", espacioRoutes);
app.use("/api/espacios", horarioRoutes);
// Rutas estáticas (admin, historial) antes de la ruta dinámica /:id.
app.use("/api/reservas", gestionReservasRoutes);
app.use("/api/reservas", reservaRoutes);
app.use("/api/bloqueos", bloqueoRoutes);
app.use("/api/pagos", pagoRoutes);
app.use(errorHandler);
export default app;
