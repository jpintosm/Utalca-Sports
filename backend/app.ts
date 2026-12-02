import express from "express";
import swaggerUi from "swagger-ui-express";

import authRoutes from "./src/routes/auth.routes";
import espacioRoutes from "./src/routes/espacio.routes";
import horarioRoutes from "./src/routes/horario.routes";
import reservaRoutes from "./src/routes/reserva.routes";
import bloqueoRoutes from "./src/routes/bloqueo.routes";

import { errorHandler } from "./src/middlewares/error.middleware";
import specs from "./src/swagger";

const app = express();

app.use(express.json());

// =====================================
// RUTAS DE LA API
// =====================================

app.use("/api/auth", authRoutes);

app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(specs));

app.use("/api/espacios", espacioRoutes);
app.use("/api/espacios", horarioRoutes);

app.use("/api/reservas", reservaRoutes);

app.use("/api/bloqueos", bloqueoRoutes);

// =====================================
// MANEJO DE ERRORES
// =====================================

app.use(errorHandler);

export default app;