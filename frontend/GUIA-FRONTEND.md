# UTalca Sports — frontend, bloque 1

React + TypeScript + Vite + Bootstrap + React Router. Incluye login, sesión, catálogo, detalle, disponibilidad, reserva, cancelación e historial. La API es la única fuente de persistencia. No hay datos ficticios.

## Desarrollo

Node.js compatible con Vite 7 (20.19+ o 22.12+). Desde `frontend`, `npm install`, copiar `.env.example` a `.env` si se desea cambiar la configuración y ejecutar `npm run dev`. El proxy de Vite dirige `/api` a `http://localhost:3000`. Mantener backend y PostgreSQL ejecutándose en otra terminal. `npm run build` valida TypeScript y genera `dist`. En despliegue configurar proxy del servidor y fallback SPA.

## Arquitectura y seguridad

`pages` organiza las vistas, `components` reutiliza props tipadas, `services` centraliza Fetch API y Bearer, `context` mantiene la sesión y `hooks` gestiona carga/error/vacío con useEffect y AbortController. sessionStorage permite recarga dentro de la pestaña; es accesible a JavaScript y vulnerable a XSS. La API valida permisos; el frontend no constituye una barrera de seguridad. No almacenar secretos en variables VITE_.

## Verificación pendiente en navegador

- Iniciar sesión con cuenta existente; probar credenciales inválidas.
- Explorar catálogo y elegir fecha con horario disponible.
- Confirmar reserva, comprobar lista personal, cancelar y verificar historial.
- Recargar la página para comprobar persistencia; verificar salida de sesión y error de conexión.
- Panel administrativo, Webpay en interfaz y PWA se incorporarán en los siguientes bloques.

## Adaptación a los mockups

Tema oscuro, acento naranja, cuatro categorías deportivas con filtros, navegación inferior móvil, selección de horario y confirmación, historial como pestaña de reservas. El administrador recibe un dashboard diferenciado con los cuatro módulos de gestión identificados como pendientes (sin acciones ficticias). El siguiente bloque implementará sus vistas y los pagos. La interfaz no constituye por sí sola una barrera de seguridad.
