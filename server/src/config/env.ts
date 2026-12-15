export interface Env {
  HOST: string;
  PORT: number;
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const host = raw.HOST ?? '127.0.0.1';
  if (typeof host !== 'string' || host === '') {
    throw new Error('HOST must be a non-empty string');
  }

  const port = Number(raw.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `PORT must be an integer 1-65535, got "${String(raw.PORT)}"`,
    );
  }

  return { ...raw, HOST: host, PORT: port };
}
