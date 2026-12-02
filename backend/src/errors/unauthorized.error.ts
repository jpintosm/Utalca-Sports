class UnauthorizedError extends Error {
  constructor(message: string = "Credenciales inválidas") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export default UnauthorizedError;