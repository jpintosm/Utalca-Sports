import express from "express";
import GestionReservasController from "../controllers/gestion-reservas.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";
const router = express.Router();
const controller = new GestionReservasController();
const admin = authorizeRoles("Administrador");
const propio = authorizeRoles("Usuario", "Administrador");

/**
 * @swagger
 * /api/reservas/admin:
 *   get:
 *     summary: Listar todas las reservas
 *     description: Solo administradores. Filtro opcional por estado. Orden descendente por fecha y hora. Devuelve un arreglo vacío cuando no hay coincidencias.
 *     tags:
 *       - Reservas
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: estado
 *         in: query
 *         schema:
 *           type: string
 *           enum: [Activa, Cancelada, Finalizada]
 *     responses:
 *       200:
 *         description: Operación exitosa
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 allOf:
 *                   - $ref: '#/components/schemas/ReservaDetalle'
 *                   - type: object
 *                     required: [id_espacio, nombre_usuario, apellido_usuario]
 *                     properties:
 *                       id_espacio:
 *                         type: integer
 *                       nombre_usuario:
 *                         type: string
 *                       apellido_usuario:
 *                         type: string
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get("/admin", authenticate, admin, controller.listar);

/**
 * @swagger
 * /api/reservas/historial:
 *   get:
 *     summary: Consultar mi historial
 *     description: Solo reservas canceladas y finalizadas del usuario autenticado. Orden descendente por fecha y hora. Devuelve un arreglo vacío cuando no hay coincidencias.
 *     tags:
 *       - Reservas
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Operación exitosa
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/ReservaDetalle'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get("/historial", authenticate, propio, controller.historial);

/**
 * @swagger
 * /api/reservas/admin/{id}:
 *   patch:
 *     summary: Reprogramar reserva
 *     description: Solo administradores. Traslada una reserva activa a otro horario futuro disponible del mismo espacio. El horario anterior queda libre cuando procede.
 *     tags:
 *       - Reservas
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/ReservaId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [id_horario]
 *             additionalProperties: false
 *             properties:
 *               id_horario:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 2147483647
 *     responses:
 *       200:
 *         description: Operación exitosa
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Reserva'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       409:
 *         $ref: '#/components/responses/Conflict'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 *       404:
 *         description: Reserva u horario no encontrado
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.patch("/admin/:id", authenticate, admin, controller.reprogramar);

/**
 * @swagger
 * /api/reservas/admin/{id}/cancelar:
 *   patch:
 *     summary: Cancelar reserva administrativamente
 *     description: Solo administradores. Cancela una reserva activa y conserva el registro, incluso si el horario ya comenzó.
 *     tags:
 *       - Reservas
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/ReservaId'
 *     responses:
 *       200:
 *         description: Operación exitosa
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Reserva'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       409:
 *         $ref: '#/components/responses/Conflict'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 *       404:
 *         description: Reserva u horario no encontrado
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.patch("/admin/:id/cancelar", authenticate, admin, controller.cancelar);

/**
 * @swagger
 * /api/reservas/admin/{id}/finalizar:
 *   patch:
 *     summary: Finalizar reserva
 *     description: Solo administradores. Marca una reserva activa como Finalizada cuando termina su horario.
 *     tags:
 *       - Reservas
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/ReservaId'
 *     responses:
 *       200:
 *         description: Operación exitosa
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Reserva'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       409:
 *         $ref: '#/components/responses/Conflict'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 *       404:
 *         description: Reserva u horario no encontrado
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.patch("/admin/:id/finalizar", authenticate, admin, controller.finalizar);

export default router;
