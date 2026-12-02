
import express from "express";
import HorarioController from "../controllers/horario.controller";
import { authenticate } from "../middlewares/auth.middleware";

const router = express.Router();

const controller = new HorarioController();

// =====================================
// OBTENER HORARIOS DE UN ESPACIO
// =====================================

/**
 * @swagger
 * /api/espacios/{id}/horarios:
 *   get:
 *     summary: Obtener horarios de un espacio deportivo
 *     description: Retorna todos los horarios registrados para un espacio deportivo.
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
 *       404:
 *         $ref: '#/components/responses/EspacioNotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get(
  "/:id/horarios",
  authenticate,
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
 *     description: Retorna los horarios de un espacio deportivo e informa si están disponibles, reservados, bloqueados, deshabilitados o si su hora de inicio ya pasó.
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
 *           example: "2026-12-03"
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
 *       404:
 *         $ref: '#/components/responses/EspacioNotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get(
  "/:id/disponibilidad",
  authenticate,
  controller.getByEspacioAndFecha
);

export default router;
