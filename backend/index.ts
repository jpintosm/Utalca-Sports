import app from "./app";

import {
  getJwtSecret,
  getBackendPort,
} from "./src/config/env";

// =====================================
// VALIDAR CONFIGURACIÓN
// =====================================

getJwtSecret();

const port = getBackendPort();

// =====================================
// INICIAR SERVIDOR
// =====================================

app.listen(port, () => {
  console.log(
    `Servidor UTalca Sports ejecutándose en puerto ${port}`
  );
});