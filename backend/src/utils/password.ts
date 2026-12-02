import bcrypt from "bcryptjs";

const SALT_ROUNDS = 12;

export async function hashPassword(
  password: string
): Promise<string> {
  if (
    password.length === 0 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    throw new Error("Longitud de contraseña inválida");
  }

  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function comparePassword(
  password: string,
  hashedPassword: string
): Promise<boolean> {
  if (Buffer.byteLength(password, "utf8") > 72) {
    return false;
  }

  return bcrypt.compare(password, hashedPassword);
}

export function isPasswordHash(value: string): boolean {
  return /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(value);
}