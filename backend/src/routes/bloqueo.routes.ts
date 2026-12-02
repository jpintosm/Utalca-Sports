
import express from "express";

import BloqueoController from "../controllers/bloqueo.controller";

import {
  authenticate,
} from "../middlewares/auth.middleware";

import {
  authorizeRoles,
} from "../middlewares/role.middleware";

const router = express.Router();

const controller = new BloqueoController();

// =====================================
// OBTENER BLOQUEO POR ID
// =====================================

/**
 * @swagger
 * /api/bloqueos/{id}:
 *   get:
 *     summary: Obtener un bloqueo por ID
 *     tags:
 *       - Bloqueos
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID del bloqueo
 *     responses:
 *       200:
 *         description: Bloqueo encontrado
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Bloqueo'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: Bloqueo no encontrado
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
  authorizeRoles("Administrador"),
  controller.getBloqueo
);

// =====================================
// CREAR BLOQUEO
// =====================================

/**
 * @swagger
 * /api/bloqueos:
 *   post:
 *     summary: Bloquear un horario
 *     description: Permite al administrador bloquear un horario que no tenga una reserva activa ni un bloqueo existente.
 *     tags:
 *       - Bloqueos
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
 *               - motivo
 *             properties:
 *               id_horario:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 2147483647
 *                 example: 2
 *               motivo:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 100
 *                 example: Mantención
 *               descripcion:
 *                 type: string
 *                 nullable: true
 *                 example: Mantención programada de la cancha
 *     responses:
 *       201:
 *         description: Horario bloqueado correctamente
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Bloqueo'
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
  authorizeRoles("Administrador"),
  controller.createBloqueo
);

// =====================================
// ELIMINAR BLOQUEO
// =====================================

/**
 * @swagger
 * /api/bloqueos/{id}:
 *   delete:
 *     summary: Eliminar un bloqueo
 *     tags:
 *       - Bloqueos
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID del bloqueo
 *     responses:
 *       200:
 *         description: Bloqueo eliminado correctamente
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Bloqueo'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: Bloqueo no encontrado
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.delete(
  "/:id",
  authenticate,
  authorizeRoles("Administrador"),
  controller.removeBloqueo
);

export default router;
