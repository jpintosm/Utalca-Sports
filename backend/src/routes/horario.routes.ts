import express from "express";
import HorarioController from "../controllers/horario.controller";
import GestionHorariosController from "../controllers/gestion-horarios.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";

const router = express.Router();
const controller = new HorarioController();
const gestion = new GestionHorariosController();

/**
 * @swagger
 * /api/espacios/{id}/horarios:
 *   get:
 *     summary: Obtener horarios de un espacio deportivo
 *     description: Los usuarios pueden consultar los horarios de espacios habilitados. Los administradores pueden consultar todos los espacios.
 *     tags: [Horarios]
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
 *   post:
 *     summary: Crear horario (administrador)
 *     description: Crea un horario futuro sin duplicados ni superposiciones. El estado predeterminado es Habilitado.
 *     tags: [Horarios]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/EspacioId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: false
 *             required: [fecha, hora_inicio, hora_fin]
 *             properties:
 *               fecha:
 *                 type: string
 *                 format: date
 *               hora_inicio:
 *                 type: string
 *                 example: '10:00:00'
 *               hora_fin:
 *                 type: string
 *                 example: '11:00:00'
 *               estado:
 *                 type: string
 *                 enum: [Habilitado, Deshabilitado]
 *                 default: Habilitado
 *     responses:
 *       201:
 *         description: Horario creado
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Horario'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/EspacioNotFound'
 *       409:
 *         description: Horario duplicado o superpuesto
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get("/:id/horarios", authenticate, authorizeRoles("Usuario", "Administrador"), controller.getByEspacio);
router.post("/:id/horarios", authenticate, authorizeRoles("Administrador"), gestion.crear);

/**
 * @swagger
 * /api/espacios/{id}/horarios/{idHorario}:
 *   patch:
 *     summary: Modificar horario (administrador)
 *     description: Actualiza fecha, horas o estado de un horario futuro. No permite alterar horarios con reservas activas o bloqueos, ni cambiar intervalos que tengan historial de reservas.
 *     tags: [Horarios]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/EspacioId'
 *       - name: idHorario
 *         in: path
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 2147483647
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: false
 *             minProperties: 1
 *             properties:
 *               fecha:
 *                 type: string
 *                 format: date
 *               hora_inicio:
 *                 type: string
 *                 example: '11:00:00'
 *               hora_fin:
 *                 type: string
 *                 example: '12:00:00'
 *               estado:
 *                 type: string
 *                 enum: [Habilitado, Deshabilitado]
 *     responses:
 *       200:
 *         description: Horario actualizado
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Horario'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: Horario inexistente o no asociado al espacio
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: Conflicto con reservas, bloqueos, historial, horario pasado o superposición
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.patch("/:id/horarios/:idHorario", authenticate, authorizeRoles("Administrador"), gestion.actualizar);

/**
 * @swagger
 * /api/espacios/{id}/disponibilidad:
 *   get:
 *     summary: Consultar disponibilidad por fecha
 *     description: Los usuarios solamente pueden consultar espacios habilitados. Los administradores pueden consultar todos los espacios, aunque los deshabilitados no permiten nuevas reservas.
 *     tags: [Disponibilidad]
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
router.get("/:id/disponibilidad", authenticate, authorizeRoles("Usuario", "Administrador"), controller.getByEspacioAndFecha);
export default router;
