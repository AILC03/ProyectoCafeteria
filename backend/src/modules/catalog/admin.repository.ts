import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import { decodeCursor, paginate } from '../../shared/http/pagination.js';
import { notFound, invalidInput } from '../../shared/http/problem.js';
import type { Resource } from './admin.validation.js';

const metadata = {
  categories: {
    table: 'categories',
    columns: 'id,name,is_active,deleted_at,created_at,preparation_area_id',
    time: true,
  },
  products: {
    table: 'products',
    columns:
      'id,category_id,name,description,base_price_cents,image_url,image_public_id,image_version,is_available,deleted_at,created_at,updated_at',
    time: true,
  },
  'option-groups': {
    table: 'option_groups',
    columns: 'id,name,pricing_scope,deleted_at',
    time: false,
  },
  'option-values': {
    table: 'option_values',
    columns: 'id,option_group_id,name,global_surcharge_cents,is_available,deleted_at',
    time: false,
  },
} as const;
function camel(row: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key.replace(/_([a-z])/g, (_match, c: string) => c.toUpperCase()),
      value,
    ]),
  );
}
export class AdminRepository {
  constructor(readonly db: PrismaClient) {}
  async listPreparationAreas() {
    const areas = await this.db.preparationArea.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        isActive: true,
        categories: {
          where: { deletedAt: null },
          orderBy: { name: 'asc' },
          select: { id: true, name: true, isActive: true },
        },
      },
    });
    return areas.map((area) => ({
      id: area.id.toString(),
      name: area.name,
      isActive: area.isActive,
      categoryCount: String(area.categories.length),
      categories: area.categories.map((category) => ({
        id: category.id.toString(),
        name: category.name,
        isActive: category.isActive,
      })),
    }));
  }
  async list(
    resource: Resource,
    input: { limit: number; cursor?: string; includeDeleted: boolean; groupId?: string },
  ) {
    if (input.groupId && resource !== 'option-values') throw invalidInput();
    const meta = metadata[resource],
      scope = `admin-${resource}` as const;
    const filters = JSON.stringify({
      includeDeleted: input.includeDeleted,
      groupId: input.groupId ?? null,
    });
    const after = decodeCursor(input.cursor, scope, filters);
    const table = Prisma.raw(meta.table),
      columns = Prisma.raw(meta.columns);
    const time = meta.time
      ? Prisma.sql`to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`
      : Prisma.sql`'1970-01-01T00:00:00.000000Z'::text`;
    const rows = await this.db.$queryRaw<
      Record<string, unknown>[]
    >(Prisma.sql`SELECT ${columns},${time} AS position_time FROM ${table}
      WHERE ${input.includeDeleted ? Prisma.sql`true` : Prisma.sql`deleted_at IS NULL`}
      ${input.groupId ? Prisma.sql`AND option_group_id=${BigInt(input.groupId)}` : Prisma.empty}
      ${after ? (meta.time ? Prisma.sql`AND (created_at,id)>(${after.createdAt}::timestamptz,${BigInt(after.id)})` : Prisma.sql`AND id>${BigInt(after.id)}`) : Prisma.empty}
      ORDER BY ${meta.time ? Prisma.sql`created_at,id` : Prisma.sql`id`} LIMIT ${input.limit + 1}`);
    const entries = rows.map(({ position_time, ...row }) => ({
      data: camel(row),
      position: { id: String(row.id), createdAt: String(position_time) },
    }));
    return paginate(
      resource === 'categories' ? await this.withCategoryAreas(entries) : entries,
      input.limit,
      scope,
      filters,
    );
  }
  async get(resource: Resource, id: bigint) {
    const meta = metadata[resource];
    const rows = await this.db.$queryRaw<Record<string, unknown>[]>(
      Prisma.sql`SELECT ${Prisma.raw(meta.columns)} FROM ${Prisma.raw(meta.table)} WHERE id=${id}`,
    );
    if (!rows[0]) throw notFound();
    const data = camel(rows[0]);
    if (resource !== 'categories') return data;
    const [entry] = await this.withCategoryAreas([
      { data, position: { id: String(id), createdAt: '' } },
    ]);
    return entry!.data;
  }
  private async withCategoryAreas<
    T extends { data: Record<string, unknown>; position: { id: string; createdAt: string } },
  >(entries: T[]) {
    const ids = entries
      .map((entry) => entry.data.preparationAreaId)
      .filter((value): value is bigint => typeof value === 'bigint');
    const areas = ids.length
      ? await this.db.preparationArea.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(areas.map((area) => [area.id.toString(), area.name]));
    return entries.map((entry) => ({
      ...entry,
      data: {
        ...entry.data,
        preparationAreaId:
          typeof entry.data.preparationAreaId === 'bigint'
            ? entry.data.preparationAreaId.toString()
            : null,
        preparationAreaName:
          typeof entry.data.preparationAreaId === 'bigint'
            ? (names.get(entry.data.preparationAreaId.toString()) ?? null)
            : null,
      },
    }));
  }

  /**
   * Operational snapshot for the availability screen: categories, products,
   * option groups and option values, including disabled rows so they can be
   * re-enabled. Retired rows stay out.
   */
  async availabilityCatalog() {
    const [categories, products, groups, values] = await Promise.all([
      this.db.category.findMany({
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        select: { id: true, name: true, isActive: true },
      }),
      this.db.product.findMany({
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          categoryId: true,
          name: true,
          basePriceCents: true,
          isAvailable: true,
        },
      }),
      this.db.optionGroup.findMany({
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        select: { id: true, name: true },
      }),
      this.db.optionValue.findMany({
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        select: { id: true, optionGroupId: true, name: true, isAvailable: true },
      }),
    ]);
    return {
      categories: categories.map((category) => ({
        ...category,
        products: products
          .filter((product) => product.categoryId === category.id)
          .map((product) => ({
            id: product.id,
            name: product.name,
            basePriceCents: product.basePriceCents,
            isAvailable: product.isAvailable,
          })),
      })),
      optionGroups: groups.map((group) => ({
        ...group,
        values: values
          .filter((value) => value.optionGroupId === group.id)
          .map((value) => ({
            id: value.id,
            name: value.name,
            isAvailable: value.isAvailable,
          })),
      })),
    };
  }
}
