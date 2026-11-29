import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { BrevoTransport } from '../src/worker/brevo.transport.js';

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

async function main() {
  const to = process.argv[2]?.trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to))
    fail('Uso: npm run mail:test -- destinatario@ejemplo.com');

  const apiKey = process.env.BREVO_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim();
  if (!apiKey) fail('Falta BREVO_API_KEY en el entorno local.');
  if (!from) fail('Falta MAIL_FROM en el entorno local.');

  const transport = new BrevoTransport(
    apiKey,
    from,
    process.env.MAIL_FROM_NAME?.trim() || "Coffee's POS",
  );
  await transport.send({
    to,
    subject: "Prueba de correo — Coffee's POS",
    text: 'Este es un correo de prueba enviado desde el proyecto local. Si lo recibiste, Brevo está configurado correctamente.',
    messageId: `<mail-test-${randomUUID()}@cafeteria.local>`,
  });
  process.stdout.write(`Brevo aceptó el correo para ${to}. Revisa la bandeja y el spam.\n`);
}

main().catch(() => {
  process.stderr.write(
    'No se pudo enviar el correo. Revisa BREVO_API_KEY, MAIL_FROM y el remitente verificado.\n',
  );
  process.exitCode = 1;
});
