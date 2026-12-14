import express from "express";
import AuthController from "../controllers/auth.controller";

const router = express.Router();
const authController = new AuthController();

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Iniciar sesión y obtener un token JWT
 *     tags:
 *       - Autenticacion
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - correo
 *               - contrasena
 *             properties:
 *               correo:
 *                 type: string
 *                 format: email
 *                 example: usuario@utalca.cl
 *               contrasena:
 *                 type: string
 *                 format: password
 *                 writeOnly: true
 *     responses:
 *       200:
 *         description: Autenticación exitosa. El token expira en una hora.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - token
 *                 - usuario
 *               properties:
 *                 token:
 *                   type: string
 *                   description: Token JWT de autenticación
 *                 usuario:
 *                   type: object
 *                   properties:
 *                     id_usuario:
 *                       type: integer
 *                     nombre:
 *                       type: string
 *                     apellido:
 *                       type: string
 *                     correo:
 *                       type: string
 *                       format: email
 *                     rol:
 *                       type: string
 *                       example: Administrador
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         description: Credenciales inválidas o cuenta inactiva
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               message: Credenciales inválidas
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post("/login", authController.login);

export default router;