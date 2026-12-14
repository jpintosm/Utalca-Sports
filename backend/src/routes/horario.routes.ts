
import express from "express";

import HorarioController from "../controllers/horario.controller";

import {
  authenticate,
} from "../middlewares/auth.middleware";

import {
  authorizeRoles,
} from "../middlewares/role.middleware";

const router = express.Router();

const controller = new HorarioController();

// =====================================
// OBTENER HORARIOS
// =====================================

/**
 * @swagger
 * /api/espacios/{id}/horarios:
 *   get:
 *     summary: Obtener horarios de un espacio deportivo
 *     description: Los usuarios pueden consultar los horarios de espacios habilitados. Los administradores pueden consultar todos los espacios.
 *     tags:
 *       - Horarios
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/EspacioId'
 *     responses:
 *       200:
 *         description: Horarios obtenidos correctamente
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Horario'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/EspacioNotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get(
  "/:id/horarios",
  authenticate,
  authorizeRoles("Usuario", "Administrador"),
  controller.getByEspacio
);

// =====================================
// CONSULTAR DISPONIBILIDAD
// =====================================

/**
 * @swagger
 * /api/espacios/{id}/disponibilidad:
 *   get:
 *     summary: Consultar disponibilidad por fecha
 *     description: Los usuarios solamente pueden consultar espacios habilitados. Los administradores pueden consultar todos los espacios, aunque los deshabilitados no permiten nuevas reservas.
 *     tags:
 *       - Disponibilidad
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/EspacioId'
 *       - name: fecha
 *         in: query
 *         required: true
 *         description: Fecha válida en formato YYYY-MM-DD
 *         schema:
 *           type: string
 *           format: date
 *           example: "2026-12-20"
 *     responses:
 *       200:
 *         description: Disponibilidad obtenida correctamente
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/DisponibilidadHorario'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/EspacioNotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get(
  "/:id/disponibilidad",
  authenticate,
  authorizeRoles("Usuario", "Administrador"),
  controller.getByEspacioAndFecha
);

export default router;
