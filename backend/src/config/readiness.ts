import { Client } from 'pg';

/**
 * Probe de readiness con un único deadline para conectar y consultar. Usa una
 * conexión corta dedicada para no competir con el pool de la API; al vencer
 * destruye el socket para no dejar una consulta colgada consumiendo conexión.
 */
export class DatabaseReadinessProbe {
  private readonly clients = new Set<Client>();

  constructor(
    private readonly connectionString: string,
    private readonly timeoutMs = 2000,
  ) {}

  async check(): Promise<void> {
    const client = new Client({
      connectionString: this.connectionString,
      connectionTimeoutMillis: this.timeoutMs,
    });
    this.clients.add(client);

    let timer: NodeJS.Timeout | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        this.abort(client);
        reject(new Error('READINESS_TIMEOUT'));
      }, this.timeoutMs);
      timer.unref();
    });

    try {
      await Promise.race([
        (async () => {
          await client.connect();
          await client.query('SELECT 1');
        })(),
        deadline,
      ]);
    } catch (error) {
      this.abort(client);
      throw error;
    } finally {
      if (timer) clearTimeout(timer);
      this.clients.delete(client);
      await client.end().catch(() => undefined);
    }
  }

  async close(): Promise<void> {
    for (const client of this.clients) this.abort(client);
    this.clients.clear();
  }

  private abort(client: Client) {
    client.connection?.stream?.destroy();
    void client.end().catch(() => undefined);
  }
}
