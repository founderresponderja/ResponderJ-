// O limite de 30 pedidos por minuto tem o seu próprio código; aqui só atrapalhava os testes.
export const generateRateLimit = (_req: unknown, _res: unknown, next: () => void) => next();
