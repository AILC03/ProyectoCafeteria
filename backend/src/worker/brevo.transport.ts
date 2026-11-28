import type { MailTransport } from './worker.service.js';

type Fetcher = typeof fetch;

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

/**
 * Brevo transactional API over HTTPS. Render Free blocks SMTP ports, so this
 * transport deliberately does not accept an SMTP host or credentials.
 */
export class BrevoTransport implements MailTransport {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fromName = "Coffee's POS",
    private readonly fetcher: Fetcher = fetch,
  ) {
    if (apiKey.trim().length < 10) throw new Error('BREVO_API_KEY inválida');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) throw new Error('MAIL_FROM inválido');
    if (fromName.trim().length < 1 || fromName.trim().length > 70)
      throw new Error('MAIL_FROM_NAME inválido');
  }

  async send(message: { to: string; subject: string; text: string; messageId: string }) {
    const response = await this.fetcher(BREVO_URL, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'api-key': this.apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sender: { email: this.from, name: this.fromName.trim() },
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
        headers: { IdempotencyKey: message.messageId },
      }),
      signal: AbortSignal.timeout(15000),
    });
    // No leer ni registrar el cuerpo: puede contener direcciones o detalles de cuenta.
    if (!response.ok) throw new Error(`BREVO_SEND_FAILED_${response.status}`);
  }
}
