
import express from "express";

import ReservaController from "../controllers/reserva.controller";

import {
  authenticate,
} from "../middlewares/auth.middleware";

import {
  authorizeRoles,
} from "../middlewares/role.middleware";

const router = express.Router();

const controller = new ReservaController();

// =====================================
// OBTENER MIS RESERVAS ACTIVAS
// =====================================

/**
 * @swagger
 * /api/reservas/mias:
 *   get:
 *     summary: Obtener mis reservas activas
 *     description: Retorna únicamente las reservas con estado Activa pertenecientes al usuario autenticado, ordenadas por fecha y hora.
 *     tags:
 *       - Reservas
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Reservas activas obtenidas correctamente. Retorna un arreglo vacío si no existen reservas activas.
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
router.get(
  "/mias",
  authenticate,
  authorizeRoles("Usuario", "Administrador"),
  controller.getMisReservas
);

// =====================================
// OBTENER RESERVA PROPIA POR ID
// =====================================

/**
 * @swagger
 * /api/reservas/{id}:
 *   get:
 *     summary: Obtener una reserva propia por ID
 *     description: Retorna una reserva perteneciente al usuario autenticado, independientemente de su estado. No permite consultar reservas ajenas.
 *     tags:
 *       - Reservas
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/ReservaId'
 *     responses:
 *       200:
 *         description: Reserva obtenida correctamente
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
 *       404:
 *         description: Reserva inexistente o perteneciente a otro usuario
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get(
  "/:id",
  authenticate,
  authorizeRoles("Usuario", "Administrador"),
  controller.getReserva
);

// =====================================
// CREAR RESERVA
// =====================================

/**
 * @swagger
 * /api/reservas:
 *   post:
 *     summary: Crear una reserva
 *     description: Crea una reserva para el usuario autenticado sobre un horario futuro, habilitado, sin reservas activas ni bloqueos y perteneciente a un espacio deportivo habilitado.
 *     tags:
 *       - Reservas
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - id_horario
 *             properties:
 *               id_horario:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 2147483647
 *                 example: 2
 *     responses:
 *       201:
 *         description: Reserva creada correctamente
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
 *       404:
 *         description: Horario no encontrado
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         $ref: '#/components/responses/Conflict'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post(
  "/",
  authenticate,
  authorizeRoles("Usuario", "Administrador"),
  controller.createReserva
);

// =====================================
// CANCELAR RESERVA PROPIA
// =====================================

/**
 * @swagger
 * /api/reservas/{id}/cancelar:
 *   patch:
 *     summary: Cancelar una reserva propia
 *     description: Cancela una reserva activa perteneciente al usuario autenticado cuyo horario todavía no ha comenzado. Conserva el registro con estado Cancelada y permite liberar el horario si cumple las condiciones de disponibilidad.
 *     tags:
 *       - Reservas
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/ReservaId'
 *     responses:
 *       200:
 *         description: Reserva cancelada correctamente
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
 *       404:
 *         description: Reserva inexistente o perteneciente a otro usuario
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: La reserva no está activa, su horario ya comenzó o existe un conflicto concurrente.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.patch(
  "/:id/cancelar",
  authenticate,
  authorizeRoles("Usuario", "Administrador"),
  controller.cancelReserva
);

export default router;
