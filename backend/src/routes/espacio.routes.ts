
import express from "express";

import EspacioController from "../controllers/espacio.controller";

import {
  authenticate,
} from "../middlewares/auth.middleware";

import {
  authorizeRoles,
} from "../middlewares/role.middleware";

const router = express.Router();

const controller = new EspacioController();

// =====================================
// OBTENER ESPACIOS DEPORTIVOS
// =====================================

/**
 * @swagger
 * /api/espacios:
 *   get:
 *     summary: Obtener espacios deportivos
 *     description: Los usuarios visualizan los espacios habilitados. Los administradores pueden visualizar todos los espacios deportivos.
 *     tags:
 *       - Espacios deportivos
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Listado obtenido correctamente. Retorna un arreglo vacío si no existen espacios visibles.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/EspacioDeportivo'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get(
  "/",
  authenticate,
  authorizeRoles(
    "Usuario",
    "Administrador"
  ),
  controller.getAll
);

// =====================================
// CONSULTAR ESPACIO POR ID
// =====================================

/**
 * @swagger
 * /api/espacios/{id}:
 *   get:
 *     summary: Obtener un espacio deportivo por ID
 *     description: Retorna la información detallada de un espacio deportivo. Los espacios deshabilitados solamente son visibles para administradores en este endpoint.
 *     tags:
 *       - Espacios deportivos
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/EspacioId'
 *     responses:
 *       200:
 *         description: Espacio deportivo encontrado correctamente
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/EspacioDeportivo'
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
  "/:id",
  authenticate,
  authorizeRoles(
    "Usuario",
    "Administrador"
  ),
  controller.getEspacio
);

export default router;
