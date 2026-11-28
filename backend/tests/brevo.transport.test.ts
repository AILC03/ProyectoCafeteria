import { describe, expect, it, vi } from 'vitest';
import { BrevoTransport } from '../src/worker/brevo.transport.js';

const message = {
  to: 'qa@example.com',
  subject: 'Verifica tu correo',
  text: 'https://example.test/cliente/verificar-correo#token=abc',
  messageId: '<outbox-42@cafeteria.local>',
};

describe('BrevoTransport', () => {
  it('sends the expected HTTPS request with an idempotency key', async () => {
    const fetcher = vi.fn(async () => new Response('{}', { status: 201 }));
    const transport = new BrevoTransport(
      'xkeysib-test-key-123',
      'sender@example.com',
      'Cafetería',
      fetcher,
    );

    await transport.send(message);

    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      'api-key': 'xkeysib-test-key-123',
      'content-type': 'application/json',
    });
    expect(JSON.parse(String(init.body))).toEqual({
      sender: { email: 'sender@example.com', name: 'Cafetería' },
      to: [{ email: 'qa@example.com' }],
      subject: 'Verifica tu correo',
      textContent: message.text,
      headers: { IdempotencyKey: message.messageId },
    });
  });

  it('fails without echoing the response body or recipient', async () => {
    const fetcher = vi.fn(
      async () => new Response('{"message":"detalle sensible"}', { status: 400 }),
    );
    const transport = new BrevoTransport(
      'xkeysib-test-key-123',
      'sender@example.com',
      "Coffee's POS",
      fetcher,
    );

    await expect(transport.send(message)).rejects.toThrow('BREVO_SEND_FAILED_400');
  });

  it('rejects invalid local configuration', () => {
    expect(() => new BrevoTransport('short', 'sender@example.com')).toThrow('BREVO_API_KEY');
    expect(() => new BrevoTransport('xkeysib-test-key-123', 'not-an-email')).toThrow('MAIL_FROM');
  });
});
