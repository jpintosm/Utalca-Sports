import express from 'express';
import PagoController from '../controllers/pago.controller';
import PagoService from '../services/pago.service';
import { authenticate } from '../middlewares/auth.middleware';
import { authorizeRoles } from '../middlewares/role.middleware';

export function crearPagoRouter(service = new PagoService()) {
  const router = express.Router();
  const controller = new PagoController(service);
  const propio = authorizeRoles('Usuario','Administrador');
  router.use((_req,res,next) => {res.set('Cache-Control','no-store');next();});
  /**
   * @swagger
   * components:
   *   schemas:
   *     Pago:
   *       type: object
   *       properties:
   *         id_pago: {type: integer}
   *         id_reserva: {type: integer}
   *         monto: {type: integer, example: 5000}
   *         moneda: {type: string, example: CLP}
   *         estado: {type: string, enum: [Iniciando, Pendiente, Aprobado, Rechazado, Anulado, Expirado, EnRevision]}
   *         proveedor: {type: string, example: WebpayIntegracion}
   *         orden_compra: {type: string}
   *         codigo_respuesta: {type: integer, nullable: true}
   *         fecha_creacion: {type: string, format: date-time}
   *         fecha_actualizacion: {type: string, format: date-time}
   *         fecha_confirmacion: {type: string, format: date-time, nullable: true}
   * /api/pagos/reservas/{id}:
   *   post:
   *     tags: [Pagos]
   *     summary: Iniciar pago Webpay de una reserva propia
   *     description: Usuario o Administrador propietario. Sin cuerpo. Monto determinado por el servidor. El cliente envía token_ws mediante POST a url_pago. Solo integración.
   *     security: [{bearerAuth: []}]
   *     parameters:
   *       - $ref: '#/components/parameters/ReservaId'
   *     responses:
   *       201:
   *         description: Transacción creada
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/Pago'
   *                 - type: object
   *                   properties:
   *                     token_ws: {type: string}
   *                     url_pago: {type: string, format: uri}
   *       202:
   *         description: Resultado incierto, no repetir pago
   *         content:
   *           application/json:
   *             schema: {$ref: '#/components/schemas/Pago'}
   *       400: {$ref: '#/components/responses/BadRequest'}
   *       401: {$ref: '#/components/responses/Unauthorized'}
   *       403: {$ref: '#/components/responses/Forbidden'}
   *       404: {description: Reserva no encontrada}
   *       409: {$ref: '#/components/responses/Conflict'}
   *       500: {$ref: '#/components/responses/InternalServerError'}
   *   get:
   *     tags: [Pagos]
   *     summary: Listar intentos de pago de reserva propia
   *     security: [{bearerAuth: []}]
   *     parameters:
   *       - $ref: '#/components/parameters/ReservaId'
   *     responses:
   *       200:
   *         description: Intentos de pago sin tokens
   *         content:
   *           application/json:
   *             schema: {type: array, items: {$ref: '#/components/schemas/Pago'}}
   *       400: {$ref: '#/components/responses/BadRequest'}
   *       401: {$ref: '#/components/responses/Unauthorized'}
   *       403: {$ref: '#/components/responses/Forbidden'}
   *       404: {description: Reserva no encontrada}
   *       500: {$ref: '#/components/responses/InternalServerError'}
   */
  router.post('/reservas/:id', authenticate, propio, controller.iniciar);
  router.get('/reservas/:id', authenticate, propio, controller.listar);
  /**
   * @swagger
   * /api/pagos/{id}/reconciliar:
   *   post:
   *     tags: [Pagos]
   *     summary: Consultar estado del pago propio en Webpay sin confirmar nuevamente
   *     security: [{bearerAuth: []}]
   *     parameters:
   *       - name: id
   *         in: path
   *         required: true
   *         schema: {type: integer, minimum: 1, maximum: 2147483647}
   *     responses:
   *       200:
   *         description: Estado consultado
   *         content:
   *           application/json:
   *             schema: {$ref: '#/components/schemas/Pago'}
   *       400: {$ref: '#/components/responses/BadRequest'}
   *       401: {$ref: '#/components/responses/Unauthorized'}
   *       403: {$ref: '#/components/responses/Forbidden'}
   *       404: {description: Pago no encontrado}
   *       500: {$ref: '#/components/responses/InternalServerError'}
   */
  router.post('/:id/reconciliar',authenticate,propio,controller.reconciliar);
  /**
   * @swagger
   * /api/pagos/retorno:
   *   get:
   *     tags: [Pagos]
   *     summary: Retorno Webpay por navegador
   *     description: Sin JWT porque la pasarela redirige al navegador. Verifica el resultado directamente con Transbank. token_ws para retorno normal o parámetros TBK para aborto o timeout.
   *     security: []
   *     parameters:
   *       - {name: token_ws, in: query, schema: {type: string}}
   *       - {name: TBK_TOKEN, in: query, schema: {type: string}}
   *       - {name: TBK_ORDEN_COMPRA, in: query, schema: {type: string}}
   *       - {name: TBK_ID_SESION, in: query, schema: {type: string}}
   *     responses:
   *       200: {description: Estado del pago verificado o pendiente de revisión}
   *       400: {$ref: '#/components/responses/BadRequest'}
   *       404: {description: Pago no encontrado}
   *       500: {$ref: '#/components/responses/InternalServerError'}
   *   post:
   *     tags: [Pagos]
   *     summary: Retorno alternativo por formulario
   *     security: []
   *     requestBody:
   *       content:
   *         application/x-www-form-urlencoded:
   *           schema:
   *             type: object
   *             properties:
   *               token_ws: {type: string}
   *               TBK_TOKEN: {type: string}
   *               TBK_ORDEN_COMPRA: {type: string}
   *               TBK_ID_SESION: {type: string}
   *     responses:
   *       200: {description: Estado del pago verificado o pendiente de revisión}
   *       400: {$ref: '#/components/responses/BadRequest'}
   *       404: {description: Pago no encontrado}
   *       500: {$ref: '#/components/responses/InternalServerError'}
   */
  router.get('/retorno',controller.retorno);
  router.post('/retorno',express.urlencoded({extended:false,limit:'8kb',parameterLimit:10}),controller.retorno);
  return router;
}
export default crearPagoRouter();
