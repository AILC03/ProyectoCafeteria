import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { forbidden, unauthorized } from '../auth/auth.tokens.js';
import type { Principal } from '../auth/auth.types.js';
import type { StoreHourRow } from './store.schedule.js';
import type { AppearanceTheme } from './store.appearance.js';

export class StoreRepository {
  constructor(readonly db: PrismaClient) {}

  transaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return withTransaction(this.db, fn);
  }

  async status() {
    return this.transaction(async (tx) => ({
      settings: await tx.storeSettings.findUnique({ where: { id: 1 } }),
      hours: await tx.storeHour.findMany({ orderBy: { dayOfWeek: 'asc' } }),
    }));
  }

  /** Revalida que la sesión y el rol sigan vigentes dentro de la transacción. */
  async requireAdmin(tx: Prisma.TransactionClient, actor: Principal, now: Date): Promise<void> {
    await tx.$queryRaw`SELECT id FROM users WHERE id=${actor.userId} FOR SHARE`;
    await tx.$queryRaw`SELECT id FROM auth_sessions WHERE id=${actor.sessionId} FOR SHARE`;
    const session = await tx.authSession.findUnique({
      where: { id: actor.sessionId },
      select: {
        userId: true,
        revokedAt: true,
        absoluteExpiresAt: true,
        user: {
          select: {
            isActive: true,
            mustChangePin: true,
            accountType: true,
            role: { select: { name: true } },
          },
        },
      },
    });
    if (
      !session ||
      session.userId !== actor.userId ||
      session.revokedAt ||
      session.absoluteExpiresAt <= now ||
      !session.user.isActive
    )
      throw unauthorized();
    if (
      session.user.mustChangePin ||
      session.user.accountType !== 'STAFF' ||
      session.user.role.name !== 'ADMINISTRADOR'
    )
      throw forbidden();
  }

  /** Serializa la configuración con la lectura de aceptación de órdenes. */
  async lockSettings(tx: Prisma.TransactionClient) {
    await tx.$queryRaw`SELECT id FROM store_settings WHERE id=1 FOR UPDATE`;
  }

  settings(tx: Prisma.TransactionClient) {
    return tx.storeSettings.findUnique({ where: { id: 1 } });
  }

  hours(tx: Prisma.TransactionClient) {
    return tx.storeHour.findMany({ orderBy: { dayOfWeek: 'asc' } });
  }

  async replaceHours(tx: Prisma.TransactionClient, days: readonly StoreHourRow[]) {
    for (const day of days) {
      await tx.storeHour.upsert({
        where: { dayOfWeek: day.dayOfWeek },
        create: day,
        update: day,
      });
    }
    return tx.storeHour.findMany({ orderBy: { dayOfWeek: 'asc' } });
  }

  setPaused(tx: Prisma.TransactionClient, paused: boolean, now: Date) {
    return tx.storeSettings.update({
      where: { id: 1 },
      data: { ordersPaused: paused, ordersPausedAt: paused ? now : null },
    });
  }

  appearance(tx: Prisma.TransactionClient) {
    return tx.storeSettings.findUnique({
      where: { id: 1 },
      select: {
        clientBrandColor: true,
        clientAccentColor: true,
        terminalBrandColor: true,
        terminalAccentColor: true,
      },
    });
  }

  updateAppearance(tx: Prisma.TransactionClient, theme: AppearanceTheme) {
    return tx.storeSettings.update({
      where: { id: 1 },
      data: {
        clientBrandColor: theme.client.brand,
        clientAccentColor: theme.client.accent,
        terminalBrandColor: theme.terminal.brand,
        terminalAccentColor: theme.terminal.accent,
      },
      select: {
        clientBrandColor: true,
        clientAccentColor: true,
        terminalBrandColor: true,
        terminalAccentColor: true,
      },
    });
  }

  audit(tx: Prisma.TransactionClient, actorId: bigint, action: string, reason: string) {
    return tx.auditEvent.create({ data: { actorId, action, reason } });
  }
}
