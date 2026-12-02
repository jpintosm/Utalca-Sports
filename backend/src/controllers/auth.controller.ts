import {
  Request,
  Response,
  NextFunction,
} from "express";

import AuthService from "../services/auth.service";
import { ValidationError } from "../errors";

class AuthController {
  private authService = new AuthService();

  login = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const { correo, contrasena } = req.body ?? {};

      if (
        typeof correo !== "string" ||
        correo.trim().length === 0
      ) {
        throw new ValidationError(
          "El correo es obligatorio"
        );
      }

      if (
        correo.trim().length > 150 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim())
      ) {
        throw new ValidationError(
          "El formato del correo no es válido"
        );
      }

      if (
        typeof contrasena !== "string" ||
        contrasena.length === 0
      ) {
        throw new ValidationError(
          "La contraseña es obligatoria"
        );
      }

      if (Buffer.byteLength(contrasena, "utf8") > 72) {
        throw new ValidationError(
          "La longitud de la contraseña no es válida"
        );
      }

      const result = await this.authService.login(
        correo.trim(),
        contrasena
      );

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}

export default AuthController;