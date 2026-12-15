import express from "express";
import EspacioController from "../controllers/espacio.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";

const router = express.Router();
const controller = new EspacioController();
const admin = authorizeRoles("Administrador");
const lector = authorizeRoles("Usuario", "Administrador");

/**
 * @swagger
 * components:
 *   schemas:
 *     EspacioCambios:
 *       type: object
 *       additionalProperties: false
 *       properties:
 *         id_tipo:
 *           type: integer
 *           minimum: 1
 *           maximum: 2147483647
 *         nombre:
 *           type: string
 *           minLength: 1
 *           maxLength: 150
 *         ubicacion:
 *           type: string
 *           nullable: true
 *           maxLength: 200
 *         descripcion:
 *           type: string
 *           nullable: true
 *           maxLength: 5000
 *         precio:
 *           type: number
 *           nullable: true
 *           minimum: 0
 *           maximum: 99999999.99
 *           multipleOf: 0.01
 *         estado:
 *           type: string
 *           enum: [Habilitado, Deshabilitado]
 *     EspacioNuevo:
 *       allOf:
 *         - $ref: '#/components/schemas/EspacioCambios'
 *         - type: object
 *           required: [id_tipo, nombre]
 *     EspacioEstado:
 *       type: object
 *       additionalProperties: false
 *       required: [estado]
 *       properties:
 *         estado:
 *           type: string
 *           enum: [Habilitado, Deshabilitado]
 */

/**
 * @swagger
 * /api/espacios:
 *   get:
 *     summary: Obtener espacios deportivos
 *     description: Los usuarios visualizan los espacios habilitados. Los administradores pueden visualizar todos los espacios deportivos.
 *     tags: [Espacios deportivos]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Listado de espacios. Arreglo vacío si no existen espacios visibles.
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
 *   post:
 *     summary: Crear espacio deportivo (administrador)
 *     description: El nombre y el tipo son obligatorios. El estado predeterminado es Habilitado y los campos opcionales omitidos se almacenan como null.
 *     tags: [Espacios deportivos]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/EspacioNuevo'
 *     responses:
 *       201:
 *         description: Espacio creado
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
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get("/", authenticate, lector, controller.getAll);
router.post("/", authenticate, admin, controller.crearEspacio);

/**
 * @swagger
 * /api/espacios/tipos:
 *   get:
 *     summary: Consultar tipos de espacios (administrador)
 *     tags: [Espacios deportivos]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Tipos registrados
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id_tipo:
 *                     type: integer
 *                   nombre:
 *                     type: string
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get("/tipos", authenticate, admin, controller.getTipos);

/**
 * @swagger
 * /api/espacios/{id}:
 *   get:
 *     summary: Obtener un espacio deportivo por ID
 *     description: Los espacios deshabilitados solamente son visibles para administradores.
 *     tags: [Espacios deportivos]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/EspacioId'
 *     responses:
 *       200:
 *         description: Espacio encontrado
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
 *   patch:
 *     summary: Editar espacio deportivo (administrador)
 *     description: Actualiza únicamente los campos enviados y conserva las relaciones existentes. Debe enviarse al menos un campo.
 *     tags: [Espacios deportivos]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/EspacioId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/EspacioCambios'
 *     responses:
 *       200:
 *         description: Espacio actualizado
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
router.get("/:id", authenticate, lector, controller.getEspacio);
router.patch("/:id", authenticate, admin, controller.editarEspacio);

/**
 * @swagger
 * /api/espacios/{id}/estado:
 *   patch:
 *     summary: Habilitar o deshabilitar espacio (administrador)
 *     description: Impide nuevas reservas en espacios deshabilitados sin cancelar ni eliminar las existentes.
 *     tags: [Espacios deportivos]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/EspacioId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/EspacioEstado'
 *     responses:
 *       200:
 *         description: Estado actualizado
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
router.patch("/:id/estado", authenticate, admin, controller.cambiarEstado);

export default router;
