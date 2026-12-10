import type { Prisma } from '../../generated/prisma/client.js';
import { z } from 'zod';
import { HttpProblem, notFound } from '../../shared/http/problem.js';
import type { Principal } from '../auth/auth.types.js';
import { unauthorized, forbidden } from '../auth/auth.tokens.js';
import { AdminRepository } from './admin.repository.js';
import * as input from './admin.validation.js';

type Tx = Prisma.TransactionClient;
const categorySelect = {
  id: true,
  name: true,
  isActive: true,
  deletedAt: true,
  createdAt: true,
  preparationAreaId: true,
  preparationArea: { select: { name: true } },
} as const;
type CategoryRow = Prisma.CategoryGetPayload<{ select: typeof categorySelect }>;
function categoryDto(category: CategoryRow) {
  return {
    id: category.id.toString(),
    name: category.name,
    isActive: category.isActive,
    deletedAt: category.deletedAt,
    createdAt: category.createdAt,
    preparationAreaId: category.preparationAreaId?.toString() ?? null,
    preparationAreaName: category.preparationArea?.name ?? null,
  };
}
export const conflict = (detail = 'La operación dejaría una configuración inválida') =>
  new HttpProblem(409, 'CATALOG_CONFLICT', 'Conflicto de catálogo', detail);
export class AdminService {
  constructor(
    readonly repository: AdminRepository,
    readonly now: () => Date = () => new Date(),
  ) {}
  async write<T>(actor: Principal, action: string, fn: (tx: Tx) => Promise<T>, cashier = false) {
    return this.repository.db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id=${actor.userId} FOR SHARE`;
        const session = await tx.authSession.findUnique({
          where: { id: actor.sessionId },
          include: { user: { include: { role: true } } },
        });
        if (
          !session ||
          session.revokedAt ||
          session.absoluteExpiresAt <= this.now() ||
          !session.user.isActive ||
          session.user.id !== actor.userId
        )
          throw unauthorized();
        if (
          session.user.mustChangePin ||
          !(cashier ? ['CAJERO', 'ADMINISTRADOR'] : ['ADMINISTRADOR']).includes(
            session.user.role.name,
          )
        )
          throw forbidden();
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(2026,1)`;
        const result = await fn(tx);
        await tx.auditEvent.create({
          data: { actorId: actor.userId, action, reason: 'Modificación autorizada de catálogo' },
        });
        return result;
      },
      { timeout: 15000 },
    );
  }
  private async preparationArea(tx: Tx, id: bigint) {
    const row = await tx.preparationArea.findUnique({ where: { id } });
    if (!row) throw notFound();
    return row;
  }
  private async assertAreaName(tx: Tx, name: string, exceptId?: bigint) {
    const rows = await tx.preparationArea.findMany({ select: { id: true, name: true } });
    if (
      rows.some(
        (row) =>
          row.id !== exceptId &&
          row.name.toLocaleLowerCase('es-MX') === name.toLocaleLowerCase('es-MX'),
      )
    )
      throw conflict('Ya existe un área de preparación con ese nombre');
  }
  private async category(tx: Tx, id: bigint) {
    const row = await tx.category.findFirst({ where: { id, deletedAt: null } });
    if (!row) throw notFound();
    return row;
  }
  private async product(tx: Tx, id: bigint) {
    const row = await tx.product.findFirst({ where: { id, deletedAt: null } });
    if (!row) throw notFound();
    return row;
  }
  private async group(tx: Tx, id: bigint) {
    const row = await tx.optionGroup.findFirst({ where: { id, deletedAt: null } });
    if (!row) throw notFound();
    return row;
  }
  private async value(tx: Tx, id: bigint) {
    const row = await tx.optionValue.findFirst({ where: { id, deletedAt: null } });
    if (!row) throw notFound();
    return row;
  }
  availabilityCatalog() {
    return this.repository.availabilityCatalog();
  }
  listPreparationAreas() {
    return this.repository.listPreparationAreas();
  }
  private async areaDto(tx: Tx, id: bigint) {
    const area = await tx.preparationArea.findUniqueOrThrow({
      where: { id },
      include: {
        categories: {
          where: { deletedAt: null },
          orderBy: { name: 'asc' },
          select: { id: true, name: true, isActive: true },
        },
      },
    });
    return {
      id: area.id.toString(),
      name: area.name,
      isActive: area.isActive,
      categoryCount: String(area.categories.length),
      categories: area.categories.map((category) => ({
        id: category.id.toString(),
        name: category.name,
        isActive: category.isActive,
      })),
    };
  }
  private async assignCategories(tx: Tx, areaId: bigint, categoryIds: bigint[], replace: boolean) {
    const found = await tx.category.findMany({
      where: { id: { in: categoryIds }, deletedAt: null },
      select: { id: true },
    });
    if (found.length !== categoryIds.length) throw notFound();
    if (replace) {
      await tx.category.updateMany({
        where: {
          preparationAreaId: areaId,
          ...(categoryIds.length > 0 ? { id: { notIn: categoryIds } } : {}),
        },
        data: { preparationAreaId: null, autoDisabledByArea: false },
      });
    }
    if (categoryIds.length === 0) return;
    await tx.category.updateMany({
      where: { id: { in: categoryIds }, autoDisabledByArea: true },
      data: { isActive: true, autoDisabledByArea: false },
    });
    await tx.category.updateMany({
      where: { id: { in: categoryIds } },
      data: { preparationAreaId: areaId, autoDisabledByArea: false },
    });
  }
  createPreparationArea(actor: Principal, data: z.infer<typeof input.preparationAreaCreate>) {
    return this.write(actor, 'PREPARATION_AREA_CREATED', async (tx) => {
      await this.assertAreaName(tx, data.name);
      const area = await tx.preparationArea.create({ data: { name: data.name } });
      await this.assignCategories(tx, area.id, data.categoryIds, false);
      return this.areaDto(tx, area.id);
    });
  }
  updatePreparationArea(
    actor: Principal,
    id: bigint,
    data: z.infer<typeof input.preparationAreaPatch>,
  ) {
    const action =
      data.isActive === false
        ? 'PREPARATION_AREA_DISABLED'
        : data.isActive === true
          ? 'PREPARATION_AREA_ENABLED'
          : 'PREPARATION_AREA_UPDATED';
    return this.write(actor, action, async (tx) => {
      const current = await this.preparationArea(tx, id);
      if (data.name !== undefined) await this.assertAreaName(tx, data.name, id);
      if (data.name !== undefined)
        await tx.preparationArea.update({ where: { id }, data: { name: data.name } });
      if (data.categoryIds !== undefined)
        await this.assignCategories(tx, id, data.categoryIds, true);
      if (data.isActive === false && current.isActive) {
        const enabled = await tx.preparationArea.count({ where: { isActive: true } });
        if (enabled <= 1) throw conflict('Debe existir al menos un área habilitada');
        const pending = await tx.orderPreparationPart.count({
          where: { areaId: id, status: 'PENDING' },
        });
        if (pending > 0) throw conflict('El área tiene preparaciones pendientes');
        await tx.preparationArea.update({ where: { id }, data: { isActive: false } });
        await tx.category.updateMany({
          where: { preparationAreaId: id, isActive: true, deletedAt: null },
          data: { isActive: false, autoDisabledByArea: true },
        });
      } else if (data.isActive === true && !current.isActive) {
        await tx.preparationArea.update({ where: { id }, data: { isActive: true } });
        await tx.category.updateMany({
          where: { preparationAreaId: id, autoDisabledByArea: true, deletedAt: null },
          data: { isActive: true, autoDisabledByArea: false },
        });
      }
      const area = await tx.preparationArea.findUniqueOrThrow({ where: { id } });
      if (!area.isActive) {
        await tx.category.updateMany({
          where: { preparationAreaId: id, isActive: true, deletedAt: null },
          data: { isActive: false, autoDisabledByArea: true },
        });
      }
      return this.areaDto(tx, id);
    });
  }
  deletePreparationArea(actor: Principal, id: bigint) {
    return this.write(actor, 'PREPARATION_AREA_DELETED', async (tx) => {
      const area = await this.preparationArea(tx, id);
      if (area.isActive) {
        const enabled = await tx.preparationArea.count({ where: { isActive: true } });
        if (enabled <= 1) throw conflict('Debe existir al menos un área habilitada');
      }
      const categories = await tx.category.count({ where: { preparationAreaId: id } });
      if (categories > 0) throw conflict('El área conserva categorías asignadas');
      const pending = await tx.orderPreparationPart.count({
        where: { areaId: id, status: 'PENDING' },
      });
      if (pending > 0) throw conflict('El área tiene preparaciones pendientes');
      await tx.preparationArea.delete({ where: { id } });
      return { id: area.id.toString(), name: area.name };
    });
  }
  private async availablePreparationArea(tx: Tx, id: bigint) {
    const area = await tx.preparationArea.findUnique({ where: { id } });
    if (!area) throw notFound();
    if (!area.isActive) throw conflict('El área de preparación está deshabilitada');
    return area;
  }
  createCategory(actor: Principal, data: z.infer<typeof input.categoryCreate>) {
    return this.write(actor, 'CATEGORY_CREATED', async (tx) => {
      if (data.preparationAreaId !== undefined && data.preparationAreaId !== null)
        await this.availablePreparationArea(tx, data.preparationAreaId);
      const category = await tx.category.create({ data, select: categorySelect });
      return categoryDto(category);
    });
  }
  updateCategory(actor: Principal, id: bigint, data: z.infer<typeof input.categoryPatch>) {
    return this.write(actor, 'CATEGORY_UPDATED', async (tx) => {
      await this.category(tx, id);
      if (data.preparationAreaId !== undefined && data.preparationAreaId !== null)
        await this.availablePreparationArea(tx, data.preparationAreaId);
      const category = await tx.category.update({ where: { id }, data, select: categorySelect });
      return categoryDto(category);
    });
  }
  deleteCategory(actor: Principal, id: bigint) {
    return this.write(actor, 'CATEGORY_RETIRED', async (tx) => {
      await this.category(tx, id);
      if (await tx.product.count({ where: { categoryId: id } }))
        throw conflict('La categoría conserva productos asociados, incluidos los retirados');
      const category = await tx.category.update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false },
        select: categorySelect,
      });
      return categoryDto(category);
    });
  }
  createProduct(actor: Principal, data: z.infer<typeof input.productCreate>) {
    return this.write(actor, 'PRODUCT_CREATED', async (tx) => {
      const category = await this.category(tx, data.categoryId);
      if (!category.isActive) throw conflict('Categoría inactiva');
      return tx.product.create({ data });
    });
  }
  updateProduct(actor: Principal, id: bigint, data: z.infer<typeof input.productPatch>) {
    return this.write(actor, 'PRODUCT_UPDATED', async (tx) => {
      await this.product(tx, id);
      if (data.categoryId) {
        const category = await this.category(tx, data.categoryId);
        if (!category.isActive) throw conflict('Categoría inactiva');
      }
      return tx.product.update({ where: { id }, data });
    });
  }
  deleteProduct(actor: Principal, id: bigint) {
    return this.write(actor, 'PRODUCT_RETIRED', async (tx) => {
      await this.product(tx, id);
      return tx.product.update({
        where: { id },
        data: { deletedAt: new Date(), isAvailable: false },
      });
    });
  }
  availability(actor: Principal, id: bigint, isAvailable: boolean) {
    return this.write(
      actor,
      'PRODUCT_AVAILABILITY',
      async (tx) => {
        await this.product(tx, id);
        return tx.product.update({ where: { id }, data: { isAvailable } });
      },
      true,
    );
  }
  categoryAvailability(actor: Principal, id: bigint, isActive: boolean) {
    return this.write(
      actor,
      'CATEGORY_AVAILABILITY',
      async (tx) => {
        await this.category(tx, id);
        return tx.category.update({
          where: { id },
          data: { isActive, autoDisabledByArea: false },
          select: { id: true, name: true, isActive: true },
        });
      },
      true,
    );
  }
  valueAvailability(actor: Principal, id: bigint, isAvailable: boolean) {
    return this.write(
      actor,
      'OPTION_VALUE_AVAILABILITY',
      async (tx) => {
        await this.value(tx, id);
        return tx.optionValue.update({
          where: { id },
          data: { isAvailable },
          select: { id: true, optionGroupId: true, name: true, isAvailable: true },
        });
      },
      true,
    );
  }
  createGroup(actor: Principal, data: z.infer<typeof input.groupCreate>) {
    return this.write(actor, 'OPTION_GROUP_CREATED', (tx) => tx.optionGroup.create({ data }));
  }
  updateGroup(actor: Principal, id: bigint, data: z.infer<typeof input.groupPatch>) {
    return this.write(actor, 'OPTION_GROUP_UPDATED', async (tx) => {
      const group = await this.group(tx, id);
      if (
        data.pricingScope &&
        data.pricingScope !== group.pricingScope &&
        ((await tx.optionValue.count({ where: { optionGroupId: id } })) ||
          (await tx.productOptionGroup.count({ where: { optionGroupId: id } })))
      )
        throw conflict(
          'Un grupo con valores o asignaciones conserva su alcance; crea un grupo nuevo',
        );
      return tx.optionGroup.update({ where: { id }, data });
    });
  }
  deleteGroup(actor: Principal, id: bigint) {
    return this.write(actor, 'OPTION_GROUP_RETIRED', async (tx) => {
      await this.group(tx, id);
      if (
        await tx.productOptionGroup.count({
          where: { optionGroupId: id, product: { deletedAt: null } },
        })
      )
        throw conflict('Desasigna el grupo de productos activos antes de retirarlo');
      return tx.optionGroup.update({ where: { id }, data: { deletedAt: new Date() } });
    });
  }
  private price(scope: 'GLOBAL' | 'PER_PRODUCT', price: bigint | null | undefined) {
    if ((scope === 'GLOBAL' && price == null) || (scope === 'PER_PRODUCT' && price != null))
      throw conflict('El precio no corresponde al alcance del grupo');
  }
  createValue(actor: Principal, groupId: bigint, data: z.infer<typeof input.valueCreate>) {
    return this.write(actor, 'OPTION_VALUE_CREATED', async (tx) => {
      const group = await this.group(tx, groupId);
      this.price(group.pricingScope, data.globalSurchargeCents);
      const value = await tx.optionValue.create({
        data: {
          ...data,
          optionGroupId: groupId,
          globalSurchargeCents: data.globalSurchargeCents ?? null,
        },
      });
      // A group is the shared definition of its values: every product using the
      // group must receive the new value, including after an admin page reload.
      const assignments = await tx.productOptionGroup.findMany({
        where: { optionGroupId: groupId, product: { deletedAt: null } },
        select: { id: true, maxSelections: true },
      });
      if (assignments.length > 0) {
        await tx.productOptionValue.createMany({
          data: assignments.map((assignment) => ({
            productOptionGroupId: assignment.id,
            optionValueId: value.id,
            surchargeOverrideCents: group.pricingScope === 'PER_PRODUCT' ? 0n : null,
          })),
          skipDuplicates: true,
        });
        const emptyAssignments = assignments
          .filter((assignment) => assignment.maxSelections === 0)
          .map((assignment) => assignment.id);
        if (emptyAssignments.length > 0)
          await tx.productOptionGroup.updateMany({
            where: { id: { in: emptyAssignments } },
            data: { maxSelections: 1 },
          });
      }
      return value;
    });
  }
  private async validateMinimums(tx: Tx, optionValueId: bigint) {
    const assignments = await tx.productOptionValue.findMany({
      where: { optionValueId },
      include: { productOptionGroup: { include: { product: true, optionGroup: true } } },
    });
    for (const link of assignments) {
      const assignment = link.productOptionGroup;
      if (assignment.product.deletedAt || assignment.optionGroup.deletedAt) continue;
      const count = await tx.productOptionValue.count({
        where: {
          productOptionGroupId: assignment.id,
          optionValue: { deletedAt: null, isAvailable: true },
        },
      });
      if (count < assignment.minSelections)
        throw conflict('El cambio dejaría un grupo obligatorio sin opciones suficientes');
    }
  }
  updateValue(actor: Principal, id: bigint, data: z.infer<typeof input.valuePatch>) {
    return this.write(actor, 'OPTION_VALUE_UPDATED', async (tx) => {
      const value = await tx.optionValue.findFirst({
        where: { id, deletedAt: null },
        include: { optionGroup: true },
      });
      if (!value || value.optionGroup.deletedAt) throw notFound();
      this.price(
        value.optionGroup.pricingScope,
        data.globalSurchargeCents === undefined
          ? value.globalSurchargeCents
          : data.globalSurchargeCents,
      );
      const result = await tx.optionValue.update({ where: { id }, data });
      await this.validateMinimums(tx, id);
      return result;
    });
  }
  deleteValue(actor: Principal, id: bigint) {
    return this.write(actor, 'OPTION_VALUE_RETIRED', async (tx) => {
      if (!(await tx.optionValue.findFirst({ where: { id, deletedAt: null } }))) throw notFound();
      const result = await tx.optionValue.update({
        where: { id },
        data: { deletedAt: new Date(), isAvailable: false },
      });
      await this.validateMinimums(tx, id);
      // A retired value must disappear from product selections immediately,
      // not remain as an unavailable reference until an admin unchecks it.
      const assignments = await tx.productOptionValue.findMany({
        where: { optionValueId: id },
        include: { productOptionGroup: true },
      });
      if (assignments.length > 0) {
        await tx.productOptionValue.deleteMany({ where: { optionValueId: id } });
        const affected = new Map(
          assignments.map((assignment) => [
            assignment.productOptionGroupId.toString(),
            assignment.productOptionGroup,
          ]),
        );
        for (const assignment of affected.values()) {
          const remaining = await tx.productOptionValue.count({
            where: { productOptionGroupId: assignment.id },
          });
          await tx.productOptionGroup.update({
            where: { id: assignment.id },
            data: {
              maxSelections: Math.max(
                assignment.minSelections,
                Math.min(assignment.maxSelections, remaining),
              ),
            },
          });
        }
      }
      return result;
    });
  }
  async getConfiguration(id: bigint) {
    const product = await this.repository.db.product.findUnique({ where: { id } });
    if (!product) throw notFound();
    const groups = await this.repository.db.productOptionGroup.findMany({
      where: { productId: id },
      include: { product_option_value_productOptionGroupId: { orderBy: { id: 'asc' } } },
      orderBy: { id: 'asc' },
    });
    return {
      groups: groups.map((group) => ({
        groupId: group.optionGroupId,
        minSelections: group.minSelections,
        maxSelections: group.maxSelections,
        values: group.product_option_value_productOptionGroupId.map((value) => ({
          valueId: value.optionValueId,
          surchargeOverrideCents: value.surchargeOverrideCents,
        })),
      })),
    };
  }
  setConfiguration(actor: Principal, id: bigint, data: z.infer<typeof input.configuration>) {
    return this.write(actor, 'PRODUCT_CONFIGURATION', async (tx) => {
      await this.product(tx, id);
      const groupIds = data.groups.map((group) => group.groupId.toString());
      if (new Set(groupIds).size !== groupIds.length) throw conflict('Grupos repetidos');
      for (const entry of data.groups) {
        const group = await this.group(tx, entry.groupId);
        if (entry.minSelections > entry.maxSelections) throw conflict('Límites inválidos');
        const valueIds = entry.values.map((value) => value.valueId);
        if (new Set(valueIds.map(String)).size !== valueIds.length)
          throw conflict('Opciones repetidas');
        const values = await tx.optionValue.findMany({
          where: { id: { in: valueIds }, optionGroupId: group.id, deletedAt: null },
        });
        if (
          values.length !== valueIds.length ||
          values.filter((value) => value.isAvailable).length < entry.minSelections ||
          entry.maxSelections > values.length
        )
          throw conflict('Opciones ajenas, retiradas o insuficientes');
        for (const value of entry.values) {
          const stored = values.find((row) => row.id === value.valueId)!;
          this.price(group.pricingScope, stored.globalSurchargeCents);
          if (
            (group.pricingScope === 'GLOBAL' && value.surchargeOverrideCents != null) ||
            (group.pricingScope === 'PER_PRODUCT' && value.surchargeOverrideCents == null)
          )
            throw conflict('Recargo incompatible con el grupo');
        }
        const assignment = await tx.productOptionGroup.upsert({
          where: { productId_optionGroupId: { productId: id, optionGroupId: group.id } },
          create: {
            productId: id,
            optionGroupId: group.id,
            minSelections: entry.minSelections,
            maxSelections: entry.maxSelections,
          },
          update: { minSelections: entry.minSelections, maxSelections: entry.maxSelections },
        });
        await tx.productOptionValue.deleteMany({ where: { productOptionGroupId: assignment.id } });
        if (entry.values.length)
          await tx.productOptionValue.createMany({
            data: entry.values.map((value) => ({
              productOptionGroupId: assignment.id,
              optionValueId: value.valueId,
              surchargeOverrideCents: value.surchargeOverrideCents ?? null,
            })),
          });
      }
      const obsolete = await tx.productOptionGroup.findMany({
        where: {
          productId: id,
          optionGroupId: { notIn: data.groups.map((group) => group.groupId) },
        },
      });
      await tx.productOptionValue.deleteMany({
        where: { productOptionGroupId: { in: obsolete.map((group) => group.id) } },
      });
      await tx.productOptionGroup.deleteMany({
        where: { id: { in: obsolete.map((group) => group.id) } },
      });
      return data;
    });
  }
}
