import type { Prisma } from '../../generated/prisma/client.js';

export class PreparationTransaction {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  async distribute(orderId: bigint, paidAt: Date) {
    // Serializa la lectura de configuración con las escrituras de áreas/categorías.
    await this.tx.$executeRaw`SELECT pg_advisory_xact_lock(2026,1)`;
    const existing = await this.tx.orderPreparationPart.count({ where: { orderId } });
    if (existing > 0) {
      return this.tx.order.update({
        where: { id: orderId },
        data: { status: 'EN_PREPARACION', paidAt },
        select: { id: true, folio: true, status: true, paidAt: true },
      });
    }
    const items = await this.tx.orderItem.findMany({
      where: { orderId },
      select: {
        id: true,
        product: {
          select: {
            category: {
              select: {
                preparationArea: { select: { id: true, name: true, isActive: true } },
              },
            },
          },
        },
      },
    });
    const groups = new Map<bigint, { name: string; items: bigint[] }>();
    for (const item of items) {
      const area = item.product.category.preparationArea;
      if (!area?.isActive) continue;
      const group = groups.get(area.id) ?? { name: area.name, items: [] };
      group.items.push(item.id);
      groups.set(area.id, group);
    }
    if (groups.size === 0) {
      return this.tx.order.update({
        where: { id: orderId },
        data: { status: 'LISTO', paidAt, readyAt: paidAt, readyByEmployeeId: null },
        select: { id: true, folio: true, status: true, paidAt: true },
      });
    }
    for (const [areaId, group] of groups) {
      await this.tx.orderPreparationPart.create({
        data: {
          orderId,
          areaId,
          areaNameSnapshot: group.name,
          items: { create: group.items.map((orderItemId) => ({ orderItemId })) },
        },
      });
    }
    return this.tx.order.update({
      where: { id: orderId },
      data: { status: 'EN_PREPARACION', paidAt },
      select: { id: true, folio: true, status: true, paidAt: true },
    });
  }
}
