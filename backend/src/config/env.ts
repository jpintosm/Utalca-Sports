import dotenv from "dotenv";
import path from "path";

const baseDir = path.resolve(__dirname, "../..");

const backendDir =
  path.basename(baseDir) === "dist"
    ? path.dirname(baseDir)
    : baseDir;

dotenv.config({
  path: path.resolve(backendDir, "../.env"),
});

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.trim().length < 32) {
    throw new Error(
      "JWT_SECRET debe contener al menos 32 caracteres"
    );
  }

  return secret;
}

export function getBackendPort(): number {
  const port = Number(process.env.BACKEND_PORT ?? 3000);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("BACKEND_PORT no es válido");
  }

  return port;
}