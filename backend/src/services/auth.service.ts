import jwt from "jsonwebtoken";
import UserRepository from "../repositories/user.repository";
import { comparePassword } from "../utils/password";
import { getJwtSecret } from "../config/env";
import { UnauthorizedError } from "../errors";

class AuthService {
  private userRepository = new UserRepository();

  async login(correo: string, contrasena: string) {
    const user = await this.userRepository.findByEmail(correo);

    if (!user) {
      throw new UnauthorizedError();
    }

    const passwordValid = await comparePassword(
      contrasena,
      user.contrasena
    );

    if (!passwordValid || user.estado !== "Activo") {
      throw new UnauthorizedError();
    }

    const token = jwt.sign(
      {
        userId: user.id_usuario,
        role: user.rol,
      },
      getJwtSecret(),
      {
        algorithm: "HS256",
        expiresIn: "1h",
      }
    );

    return {
      token,
      usuario: {
        id_usuario: user.id_usuario,
        nombre: user.nombre,
        apellido: user.apellido,
        correo: user.correo,
        rol: user.rol,
      },
    };
  }
}

export default AuthService;