import { randomBytes, randomUUID } from 'node:crypto';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import SwaggerParser from '@apidevtools/swagger-parser';
import { Ajv } from 'ajv';
import addFormats from 'ajv-formats';
import { createDatabase } from '../../src/config/database.js';
import { createApp } from '../../src/app.js';
import { seedDemo } from '../../scripts/lib/demo-data.js';
import { AuthRepository } from '../../src/modules/auth/auth.repository.js';
import { AuthService } from '../../src/modules/auth/auth.service.js';
import { digest } from '../../src/modules/auth/auth.tokens.js';
import type { AuthConfig, Principal, RoleName } from '../../src/modules/auth/auth.types.js';
import { AdminService } from '../../src/modules/catalog/admin.service.js';
import { AdminRepository } from '../../src/modules/catalog/admin.repository.js';
import { OrdersService } from '../../src/modules/orders/orders.service.js';
import { OrdersRepository } from '../../src/modules/orders/orders.repository.js';
import { StoreRepository } from '../../src/modules/store/store.repository.js';
import { StoreService } from '../../src/modules/store/store.service.js';
import { APPEARANCE_DEFAULTS } from '../../src/modules/store/store.appearance.js';
import { decodeCursor } from '../../src/shared/http/pagination.js';

const target = process.env.CATALOG_TEST_DATABASE_URL;
const origin = 'http://localhost:5173';
type Identity = { cookie: string; csrf: string };
describe.skipIf(!target)('orders con PostgreSQL real aislado', () => {
  let db: ReturnType<typeof createDatabase>,
    auth: AuthService,
    service: OrdersService,
    admin: AdminService,
    store: StoreService,
    app: ReturnType<typeof createApp>;
  const clock = Date.now();
  const now = () => new Date(clock);
  const config: AuthConfig = {
    jwtSecret: 'c'.repeat(64),
    csrfSecret: 'd'.repeat(64),
    issuer: 'orders-test',
    audience: 'orders-web',
    secure: false,
    origin,
    ipLimit: 100,
  };
  const identities = new Map<string, Identity & { principal: Principal }>();
  let water: string, latte: string, size: string, milk: string, categoryId: bigint;
  let api: Awaited<ReturnType<typeof SwaggerParser.dereference>>;
  const ajv = new Ajv({ strict: false });
  addFormats.default(ajv);
  function conform(path: string, method: string, status: number, body: unknown) {
    const schema = api.paths![path]![method as 'get']!.responses![String(status)];
    if (!schema || !('content' in schema)) throw new Error('Schema missing');
    const validate = ajv.compile(schema.content!['application/json']!.schema!);
    expect(validate(body), JSON.stringify(validate.errors)).toBe(true);
  }
  async function identity(name: string, role: RoleName, customerNumber?: string, phone?: string) {
    const found = await db.role.findUniqueOrThrow({ where: { name: role } });
    const user = await db.user.create({
      data: {
        name,
        roleId: found.id,
        accountType: role === 'CLIENTE' ? 'CUSTOMER' : 'STAFF',
        ...(role === 'CLIENTE'
          ? { customerNumber, phone, pinHash: 'fixture-not-for-login' }
          : { username: name, passwordHash: 'fixture-not-for-login' }),
      },
    });
    const familyId = randomUUID(),
      refresh = randomBytes(32).toString('base64url'),
      expires = new Date(clock + 8 * 3600000);
    const session = await db.authSession.create({
      data: {
        userId: user.id,
        familyId,
        refreshTokenHash: digest(refresh),
        absoluteExpiresAt: expires,
      },
    });
    const csrf = auth.tokens.csrf(auth.tokens.key(`family:${familyId}`));
    const token = auth.tokens.access(user.id, session.id, expires);
    identities.set(name, {
      principal: {
        userId: user.id,
        sessionId: session.id,
        familyId,
        role,
        accountType: user.accountType,
        mustChangePin: false,
      },
      cookie: `caf_access=${token}; caf_refresh=${refresh}; caf_csrf=${csrf}`,
      csrf,
    });
  }
  const who = (name: string) => identities.get(name)!;
  function guest(): Identity {
    const csrf = auth.tokens.csrf('pre');
    return { cookie: `caf_csrf=${csrf}`, csrf };
  }
  const input = (productId = water, quantity = 1, optionValueIds: string[] = []) => ({
    paymentMethod: 'CASH',
    items: [{ productId, quantity, optionValueIds }],
  });
  function mutation(
    method: 'post' | 'patch' | 'put',
    path: string,
    actor: Identity,
    body: object,
    key: string = randomUUID(),
  ) {
    const client = request(app);
    return client[method](path)
      .set('Origin', origin)
      .set('Cookie', actor.cookie)
      .set('X-CSRF-Token', actor.csrf)
      .set('Idempotency-Key', key)
      .send(body);
  }
  const create = (
    actor: Identity,
    body: object = input(),
    key: string = randomUUID(),
    path = '/api/v1/orders',
  ) => {
    const value = body as Record<string, unknown>;
    const hasIdentity =
      value.customer !== undefined ||
      (typeof value.guestName === 'string' && value.guestName.trim().length > 0);
    const requiresBodyIdentity =
      path === '/api/v1/cashier/orders' || !actor.cookie.includes('caf_access=');
    return mutation(
      'post',
      path,
      actor,
      requiresBodyIdentity && !hasIdentity ? { ...value, guestName: 'Invitado' } : body,
      key,
    );
  };
  const get = (id: string, actor: Identity) =>
    request(app).get(`/api/v1/orders/${id}`).set('Cookie', actor.cookie);
  /** Una sola caja abierta global: el fixture la reasigna al cajero que opera. */
  async function openCash(name: string) {
    await db.cashSession.deleteMany({});
    await db.cashSession.create({
      data: {
        employeeId: who(name).principal.userId,
        openingAmountCents: 0n,
        openedAt: now(),
      },
    });
  }
  async function ensureCash(name: string) {
    const employeeId = who(name).principal.userId;
    const session = await db.cashSession.findFirst({ where: { closedAt: null } });
    if (session === null)
      return db.cashSession.create({
        data: { employeeId, openingAmountCents: 0n, openedAt: now() },
      });
    if (session.employeeId !== employeeId)
      return db.cashSession.update({ where: { id: session.id }, data: { employeeId } });
    return session;
  }
  beforeAll(async () => {
    const url = new URL(target!);
    if (
      !/^\/cafeteria_catalog_[a-f0-9]{12}$/.test(url.pathname) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    )
      throw new Error('Destino inseguro');
    db = createDatabase(url.href);
    await seedDemo(db);
    auth = new AuthService(new AuthRepository(db), config, now);
    service = new OrdersService(new OrdersRepository(db), now);
    admin = new AdminService(new AdminRepository(db), now);
    store = new StoreService(new StoreRepository(db), now);
    app = createApp({
      authService: auth,
      ordersService: service,
      storeService: store,
      catalogRateLimit: 10000,
    });
    await identity('client-one', 'CLIENTE', 'C000501', '+526641111501');
    await identity('client-two', 'CLIENTE', 'C000502', '+526641111502');
    await identity('cashier', 'CAJERO');
    await identity('prep', 'PREPARACION');
    await identity('admin', 'ADMINISTRADOR');
    const products = await db.product.findMany();
    water = products.find((p) => p.name === 'Agua (demo)')!.id.toString();
    latte = products.find((p) => p.name === 'Latte (demo)')!.id.toString();
    categoryId = products.find((p) => p.id.toString() === water)!.categoryId;
    size = (await db.optionValue.findFirstOrThrow({ where: { name: 'Chico' } })).id.toString();
    milk = (await db.optionValue.findFirstOrThrow({ where: { name: 'Entera' } })).id.toString();
    api = await SwaggerParser.dereference('docs/api/openapi.yaml');
  }, 30000);
  afterAll(async () => {
    await db?.$disconnect();
  });

  it('crea invitado CASH y STRIPE pendientes, folio y plazo; no paga ni encola', async () => {
    const counts = [await db.payment.count(), await db.sale.count(), await db.job.count()];
    for (const paymentMethod of ['CASH', 'STRIPE']) {
      const response = await create(guest(), { ...input(), paymentMethod });
      expect(response.status).toBe(201);
      conform('/api/v1/orders', 'post', 201, response.body);
      const order = response.body.data;
      expect(order.status).toBe('PENDIENTE_PAGO');
      expect(order.paymentMethod).toBe(paymentMethod);
      expect(order.folio).toBe(`A${order.id.padStart(6, '0')}`);
      expect(Date.parse(order.paymentExpiresAt) - Date.parse(order.createdAt)).toBe(30 * 60000);
      expect(order.customerId).toBeNull();
      expect(order.paidAt).toBeNull();
      expect(response.headers['cache-control']).toBe('no-store');
      expect(Object.keys(order)).not.toContain('cashQrTokenHash');
    }
    expect([await db.payment.count(), await db.sale.count(), await db.job.count()]).toEqual(counts);
  });
  it('cliente se asocia desde sesión; cajero/admin por su canal', async () => {
    const own = await create(who('client-one'));
    expect(own.status).toBe(201);
    expect(own.body.data.customerId).toBe(who('client-one').principal.userId.toString());
    expect(own.body.data.customerName).toBe('client-one');
    expect((await get(own.body.data.id, who('client-one'))).status).toBe(200);
    expect((await get(own.body.data.id, who('client-two'))).status).toBe(404);
    for (const name of ['cashier', 'admin']) {
      await openCash(name);
      const response = await create(who(name), input(), randomUUID(), '/api/v1/cashier/orders');
      expect(response.status).toBe(201);
      expect(response.body.data.source).toBe('CASHIER');
      conform('/api/v1/cashier/orders', 'post', 201, response.body);
      const stored = await db.order.findUniqueOrThrow({
        where: { id: BigInt(response.body.data.id) },
      });
      expect(stored.createdByEmployeeId).toBe(who(name).principal.userId);
    }
  });
  it('rechaza tomar órdenes de caja sin una caja abierta del propio cajero', async () => {
    await db.cashSession.deleteMany({});
    const denied = await create(who('cashier'), input(), randomUUID(), '/api/v1/cashier/orders');
    expect(denied.status).toBe(409);
    expect(denied.body.code).toBe('ORDER_CONFLICT');
    await openCash('admin');
    expect(
      (await create(who('cashier'), input(), randomUUID(), '/api/v1/cashier/orders')).status,
    ).toBe(409);
    await openCash('cashier');
    expect(
      (await create(who('cashier'), input(), randomUUID(), '/api/v1/cashier/orders')).status,
    ).toBe(201);
  });
  it('roles, invitado sin consulta y no degradar acceso inválido', async () => {
    for (const name of ['cashier', 'admin', 'prep'])
      expect((await create(who(name))).status).toBe(403);
    expect((await create(guest(), input(), randomUUID(), '/api/v1/cashier/orders')).status).toBe(
      401,
    );
    for (const name of ['client-one', 'prep'])
      expect(
        (await create(who(name), input(), randomUUID(), '/api/v1/cashier/orders')).status,
      ).toBe(403);
    const created = await create(guest());
    const id = created.body.data.id;
    expect((await get(id, guest())).status).toBe(401);
    expect((await request(app).get(`/api/v1/orders/${created.body.data.folio}`)).status).toBe(401);
    expect((await get(id, who('prep'))).status).toBe(404);
    const invalid = guest();
    invalid.cookie += '; caf_access=invalid';
    expect((await create(invalid)).status).toBe(401);
    const forced = who('client-two');
    await db.user.update({ where: { id: forced.principal.userId }, data: { mustChangePin: true } });
    expect((await create(forced)).status).toBe(403);
    await db.user.update({
      where: { id: forced.principal.userId },
      data: { mustChangePin: false },
    });
  });
  it('CSRF, Origin, clave e inputs manipulados no crean recursos', async () => {
    const before = await db.order.count();
    expect((await request(app).post('/api/v1/orders').send(input())).status).toBe(403);
    const actor = guest();
    expect(
      (
        await request(app)
          .post('/api/v1/orders')
          .set('Cookie', actor.cookie)
          .set('X-CSRF-Token', actor.csrf)
          .set('Origin', 'https://evil.example')
          .send(input())
      ).status,
    ).toBe(403);
    for (const body of [
      { ...input(), totalCents: '1' },
      { ...input(), customerId: '1' },
      { ...input(), source: 'CASHIER' },
      { ...input(), paidAt: new Date().toISOString() },
      { ...input(), items: [{ ...input().items[0], unitPriceCents: '1' }] },
      { ...input(), items: [{ ...input().items[0], quantity: 0 }] },
      { ...input(), items: [{ ...input().items[0], quantity: 100 }] },
      { ...input(), items: Array.from({ length: 51 }, () => input().items[0]) },
    ])
      expect((await create(actor, body)).status).toBe(400);
    expect((await create(actor, input(), 'predictable')).status).toBe(400);
    expect(
      (
        await request(app)
          .post('/api/v1/orders')
          .set('Origin', origin)
          .set('Cookie', actor.cookie)
          .set('X-CSRF-Token', actor.csrf)
          .send(input())
      ).status,
    ).toBe(400);
    expect(await db.order.count()).toBe(before);
  });
  it('backend calcula GLOBAL/PER_PRODUCT y rechaza duplicados, ajenas y mínimos', async () => {
    const good = input(latte, 2, [size, milk]);
    const response = await create(guest(), good);
    expect(response.status).toBe(201);
    const p = await db.product.findUniqueOrThrow({ where: { id: BigInt(latte) } });
    const group = await db.productOptionValue.findFirstOrThrow({
      where: { optionValueId: BigInt(size), productOptionGroup: { productId: p.id } },
    });
    const v = await db.optionValue.findUniqueOrThrow({ where: { id: BigInt(milk) } });
    expect(response.body.data.totalCents).toBe(
      (
        (p.basePriceCents + group.surchargeOverrideCents! + v.globalSurchargeCents!) *
        2n
      ).toString(),
    );
    expect(response.body.data.items[0].options).toHaveLength(2);
    const medium = (
      await db.optionValue.findFirstOrThrow({ where: { name: 'Mediano' } })
    ).id.toString();
    for (const ids of [[], [size], [milk], [size, milk, '999999'], [size, medium, milk]])
      expect((await create(guest(), input(latte, 1, ids))).status).toBe(409);
    expect((await create(guest(), input(latte, 1, [size, size, milk]))).status).toBe(400);
    expect((await create(guest(), input(water, 1, [milk]))).status).toBe(409);
  });
  it('agotado, retirado, categoría inactiva y opción agotada no dejan escrituras parciales', async () => {
    const before = await db.order.count();
    const p = await db.product.create({
      data: { categoryId, name: 'No disponible', basePriceCents: 100n, isAvailable: false },
    });
    expect((await create(guest(), input(p.id.toString()))).status).toBe(409);
    await db.product.update({ where: { id: p.id }, data: { isAvailable: true, deletedAt: now() } });
    expect((await create(guest(), input(p.id.toString()))).status).toBe(409);
    const cat = await db.category.create({
      data: { name: 'Inactiva para orden', isActive: false },
    });
    const hidden = await db.product.create({
      data: { categoryId: cat.id, name: 'Invisible', basePriceCents: 100n },
    });
    expect((await create(guest(), input(hidden.id.toString()))).status).toBe(409);
    await db.optionValue.update({ where: { id: BigInt(milk) }, data: { isAvailable: false } });
    expect((await create(guest(), input(latte, 1, [size, milk]))).status).toBe(409);
    await db.optionValue.update({ where: { id: BigInt(milk) }, data: { isAvailable: true } });
    await db.optionValue.update({ where: { id: BigInt(milk) }, data: { deletedAt: now() } });
    expect((await create(guest(), input(latte, 1, [size, milk]))).status).toBe(409);
    await db.optionValue.update({ where: { id: BigInt(milk) }, data: { deletedAt: null } });
    const response = await create(guest(), {
      paymentMethod: 'CASH',
      items: [...input().items, ...input(p.id.toString()).items],
    });
    expect(response.status).toBe(409);
    expect(await db.order.count()).toBe(before);
  });
  it('máximos válidos, total exacto y exceso, BIGINT amplio', async () => {
    const p = await db.product.create({
      data: { id: 9007199254740993n, categoryId, name: 'Amplio', basePriceCents: 1n },
    });
    const lines = Array.from({ length: 50 }, () => ({ productId: p.id.toString(), quantity: 99 }));
    const response = await create(guest(), { paymentMethod: 'STRIPE', items: lines });
    expect(response.status).toBe(201);
    expect(response.body.data.totalCents).toBe('4950');
    expect(response.body.data.items[0].productId).toBe('9007199254740993');
    await db.product.update({ where: { id: p.id }, data: { basePriceCents: 9999900n } });
    expect((await create(guest(), input(p.id.toString()))).body.data.totalCents).toBe('9999900');
    expect((await create(guest(), input(p.id.toString(), 2))).status).toBe(409);
  });
  it('idempotencia concurrente: una orden, misma respuesta, distinto cuerpo 409', async () => {
    const actor = who('client-one'),
      key = randomUUID(),
      before = await db.order.count();
    const responses = await Promise.all(
      Array.from({ length: 12 }, () => create(actor, input(), key)),
    );
    expect(responses.every((r) => r.status === 201)).toBe(true);
    expect(new Set(responses.map((r) => JSON.stringify(r.body))).size).toBe(1);
    expect(await db.order.count()).toBe(before + 1);
    expect((await create(actor, input(water, 2), key)).body.code).toBe('IDEMPOTENCY_CONFLICT');
    const replay = await create(actor, input(), key);
    expect(replay.body).toEqual(responses[0]!.body);
    const id = responses[0]!.body.data.id;
    await db.order.update({
      where: { id: BigInt(id) },
      data: { status: 'EXPIRADA', expiredAt: now() },
    });
    expect((await create(actor, input(), key)).body).toEqual(responses[0]!.body);
    const records = await db.idempotencyRecord.findMany({ where: { resourceId: BigInt(id) } });
    expect(records).toHaveLength(1);
    expect(records[0]!.expiresAt.getTime() - records[0]!.createdAt.getTime()).toBe(48 * 3600000);
    await db.idempotencyRecord.update({
      where: { id: records[0]!.id },
      data: { expiresAt: new Date(clock - 1) },
    });
    const next = await create(actor, input(), key);
    expect(next.status).toBe(201);
    expect(next.body.data.id).not.toBe(id);
  });
  it('clave ligada a actor/canal; carrera distinta entrada solo acepta un ganador', async () => {
    const key = randomUUID();
    const one = await create(who('client-one'), input(), key),
      two = await create(who('client-two'), input(), key);
    expect(one.body.data.id).not.toBe(two.body.data.id);
    const race = randomUUID();
    const results = await Promise.all([
      create(guest(), input(), race),
      create(guest(), input(water, 2), race),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });
  it('folios únicos en 50 creaciones concurrentes y catálogo coherente bajo lock', async () => {
    const responses = await Promise.all(Array.from({ length: 50 }, () => create(guest())));
    expect(responses.every((r) => r.status === 201)).toBe(true);
    expect(new Set(responses.map((r) => r.body.data.folio)).size).toBe(50);
    const p = await db.product.create({
      data: { categoryId, name: 'Antes', basePriceCents: 100n },
    });
    const result = await Promise.all([
      create(guest(), input(p.id.toString())),
      admin.updateProduct(who('admin').principal, p.id, { name: 'Después', basePriceCents: 200n }),
    ]);
    const snapshot = result[0].body.data.items[0];
    expect([
      ['Antes', '100'],
      ['Después', '200'],
    ]).toContainEqual([snapshot.productName, snapshot.basePriceCents]);
  }, 30000);
  it('snapshots y replay no cambian al editar/retirar producto y opciones', async () => {
    const actor = who('client-one'),
      key = randomUUID(),
      body = input(latte, 2, [size, milk]);
    const created = await create(actor, body, key);
    expect(created.status).toBe(201);
    const snapshot = structuredClone(created.body.data.items);
    const p = await db.product.findUniqueOrThrow({ where: { id: BigInt(latte) } });
    const v = await db.optionValue.findUniqueOrThrow({ where: { id: BigInt(milk) } });
    await admin.updateProduct(who('admin').principal, p.id, {
      name: 'Cambiado',
      basePriceCents: 1n,
    });
    await admin.updateValue(who('admin').principal, v.id, {
      name: 'Nombre nuevo',
      globalSurchargeCents: 1n,
    });
    await admin.deleteProduct(who('admin').principal, p.id);
    await admin.deleteValue(who('admin').principal, v.id);
    expect((await get(created.body.data.id, actor)).body.data.items).toEqual(snapshot);
    expect((await create(actor, body, key)).body).toEqual(created.body);
    expect((await create(actor, body)).status).toBe(409);
  });
  it('búsqueda mínima exacta y creación de caja con confirmación de nombre', async () => {
    for (const identifier of ['C000501', '6641111501', '+526641111501']) {
      const response = await mutation('post', '/api/v1/cashier/customers/search', who('cashier'), {
        identifier,
      });
      expect(response.status).toBe(200);
      conform('/api/v1/cashier/customers/search', 'post', 200, response.body);
      expect(Object.keys(response.body.data).sort()).toEqual([
        'customerNumber',
        'id',
        'name',
        'phone',
      ]);
      expect(response.body.data.phone).toBe('+526641111501');
    }
    const adminSearch = await mutation('post', '/api/v1/cashier/customers/search', who('admin'), {
      identifier: 'C000501',
    });
    expect(adminSearch.status).toBe(200);
    expect(adminSearch.body.data.customerNumber).toBe('C000501');
    const listed = await mutation('post', '/api/v1/cashier/customers/list', who('cashier'), {});
    expect(listed.status).toBe(200);
    conform('/api/v1/cashier/customers/list', 'post', 200, listed.body);
    expect(listed.body.data.map((customer: { name: string }) => customer.name)).toEqual(
      expect.arrayContaining(['client-one', 'client-two']),
    );
    expect(Object.keys(listed.body.data[0]).sort()).toEqual([
      'customerNumber',
      'id',
      'name',
      'phone',
    ]);
    expect(listed.body.data[0].phone).toBe('+526641111501');
    const filtered = await mutation('post', '/api/v1/cashier/customers/list', who('cashier'), {
      query: 'one',
    });
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.map((customer: { name: string }) => customer.name)).toEqual([
      'client-one',
    ]);
    expect(
      (await mutation('post', '/api/v1/cashier/customers/list', who('client-one'), {})).status,
    ).toBe(403);
    expect(
      (
        await mutation('post', '/api/v1/cashier/customers/list', who('cashier'), {
          extra: true,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await mutation('post', '/api/v1/cashier/customers/search', who('cashier'), {
          identifier: 'client',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await mutation('post', '/api/v1/cashier/customers/search', who('client-one'), {
          identifier: 'C000501',
        })
      ).status,
    ).toBe(403);
    const body = { ...input(), customer: { identifier: 'C000501', confirmedName: 'client-one' } };
    await openCash('cashier');
    const response = await mutation('post', '/api/v1/cashier/orders', who('cashier'), body);
    expect(response.status).toBe(201);
    expect(response.body.data.customerId).toBe(who('client-one').principal.userId.toString());
    expect(response.body.data.customerName).toBe('client-one');
    expect(
      (
        await mutation('post', '/api/v1/cashier/orders', who('cashier'), {
          ...body,
          customer: { ...body.customer, confirmedName: 'Incorrecto' },
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await mutation('post', '/api/v1/cashier/orders', who('cashier'), {
          ...body,
          guestName: 'Invitado',
        })
      ).status,
    ).toBe(400);
  });
  it('rechaza órdenes sin cliente registrado ni nombre de invitado', async () => {
    await ensureCash('cashier');
    const before = await db.order.count();
    const missingGuest = await mutation('post', '/api/v1/orders', guest(), input());
    expect(missingGuest.status).toBe(400);
    expect(missingGuest.body).toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    for (const guestName of ['', '   ', '\t\r\n']) {
      const invalidGuest = await mutation('post', '/api/v1/orders', guest(), {
        ...input(),
        guestName,
      });
      expect(invalidGuest.status, JSON.stringify(guestName)).toBe(400);
    }
    const missingCashierIdentity = await mutation(
      'post',
      '/api/v1/cashier/orders',
      who('cashier'),
      input(),
    );
    expect(missingCashierIdentity.status).toBe(400);
    expect(missingCashierIdentity.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });
    const bothIdentities = await mutation('post', '/api/v1/cashier/orders', who('cashier'), {
      ...input(),
      guestName: 'Invitado',
      customer: { identifier: 'C000501', confirmedName: 'client-one' },
    });
    expect(bothIdentities.status).toBe(400);
    const clientWithGuest = await mutation('post', '/api/v1/orders', who('client-one'), {
      ...input(),
      guestName: 'Invitado',
    });
    expect(clientWithGuest.status).toBe(400);
    expect(await db.order.count()).toBe(before);
  });
  it('asociación antes de pago, sin reasociar pagada/vencida ni exponer historial', async () => {
    const created = await create(guest(), { ...input(), guestName: 'Invitado' });
    const id = created.body.data.id,
      path = `/api/v1/cashier/orders/${id}/customer`;
    const selection = { identifier: 'C000501', confirmedName: 'client-one' };
    const associated = await mutation('patch', path, who('cashier'), selection);
    expect(associated.status).toBe(200);
    expect(associated.body.data.guestName).toBeNull();
    expect(associated.body.data.customerName).toBe('client-one');
    conform('/api/v1/cashier/orders/{id}/customer', 'patch', 200, associated.body);
    expect((await get(id, who('client-one'))).status).toBe(200);
    expect((await mutation('patch', path, who('prep'), selection)).status).toBe(403);
    await db.order.update({ where: { id: BigInt(id) }, data: { paidAt: now() } });
    expect(
      (
        await mutation('patch', path, who('cashier'), {
          identifier: 'C000502',
          confirmedName: 'client-two',
        })
      ).status,
    ).toBe(409);
    await db.order.update({
      where: { id: BigInt(id) },
      data: { paidAt: null, paymentExpiresAt: new Date(clock - 1) },
    });
    expect((await mutation('patch', path, who('admin'), selection)).status).toBe(409);
    expect((await get(id, who('client-one'))).body.data.customerId).toBe(
      who('client-one').principal.userId.toString(),
    );
  });
  it('asociación concurrente a pago revalida paidAt después de adquirir lock', async () => {
    const created = await create(guest()),
      id = BigInt(created.body.data.id);
    let unlock!: () => void, signalLocked!: () => void;
    const locked = new Promise<void>((resolve) => {
      signalLocked = resolve;
    });
    const release = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    const paymentFixture = db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id=${id} FOR UPDATE`;
      signalLocked();
      await release;
      await tx.order.update({ where: { id }, data: { status: 'EN_PREPARACION', paidAt: now() } });
    });
    await locked;
    const association = mutation('patch', `/api/v1/cashier/orders/${id}/customer`, who('cashier'), {
      identifier: 'C000501',
      confirmedName: 'client-one',
    }).then((result) => result);
    // Simular pago primero mientras la asociación compite por el mismo lock.
    unlock();
    await paymentFixture;
    expect((await association).status).toBe(409);
    expect((await db.order.findUniqueOrThrow({ where: { id } })).customerId).toBeNull();
  });
  async function preparing() {
    const created = await create(guest());
    expect(created.status).toBe(201);
    const id = BigInt(created.body.data.id);
    // Fixture coherente con CASH-02: paidAt aislado ya no demuestra pago exitoso.
    await db.$transaction(async (tx) => {
      const order = await tx.order.findUniqueOrThrow({ where: { id } });
      const owner = who('cashier').principal.userId;
      const session =
        (await tx.cashSession.findFirst({ where: { closedAt: null } })) ??
        (await tx.cashSession.create({ data: { employeeId: owner, openingAmountCents: 0n } }));
      const payment = await tx.payment.create({
        data: {
          orderId: id,
          method: 'CASH',
          status: 'SUCCEEDED',
          amountCents: order.totalCents,
          currency: 'MXN',
          cashierId: owner,
          cashSessionId: session.id,
          cashReceivedCents: order.totalCents,
          changeCents: 0n,
          confirmedAt: now(),
        },
      });
      const [reserved] = await tx.$queryRaw<
        { id: bigint }[]
      >`SELECT nextval(pg_get_serial_sequence('sales','id')) AS id`;
      await tx.sale.create({
        data: {
          id: reserved!.id,
          saleNumber: `V${reserved!.id.toString().padStart(6, '0')}`,
          orderId: id,
          paymentId: payment.id,
          totalCents: order.totalCents,
          soldAt: now(),
        },
      });
      await tx.order.update({ where: { id }, data: { status: 'EN_PREPARACION', paidAt: now() } });
    });
    return id;
  }
  async function partFor(orderId: bigint) {
    const area = await db.preparationArea.findFirstOrThrow({ where: { name: 'Principal' } });
    return db.orderPreparationPart.create({
      data: { orderId, areaId: area.id, areaNameSnapshot: area.name },
    });
  }
  it('historial de cocina limita LISTO a 2h por readyAt, paginado, mínimo y sin escrituras', async () => {
    const latest = await preparing();
    const edge = await preparing();
    const older = await preparing();
    const future = await preparing();
    for (const [id, offset] of [
      [latest, 0],
      [edge, -7200000],
      [older, -7200001],
      [future, 1],
    ] as const) {
      const part = await partFor(id);
      await mutation('post', `/api/v1/preparation/parts/${part.id}/ready`, who('prep'), {});
      await db.order.update({
        where: { id },
        data: { readyAt: new Date(now().getTime() + offset) },
      });
    }
    const path = '/api/v1/preparation/orders/history';
    const fetchHistory = (query = '', actor = who('prep')) =>
      request(app)
        .get(path + query)
        .set('Cookie', actor.cookie);
    const auditCount = await db.auditEvent.count();
    const result = await fetchHistory();
    expect(result.status).toBe(200);
    conform(path, 'get', 200, result.body);
    const ids = result.body.data.map((order: { id: string }) => order.id);
    expect(ids).toContain(latest.toString());
    expect(ids).toContain(edge.toString());
    expect(ids).not.toContain(older.toString());
    expect(ids).not.toContain(future.toString());
    expect(Object.keys(result.body.data[0]).sort()).toEqual([
      'customerName',
      'folio',
      'guestName',
      'id',
      'items',
      'readyAt',
    ]);
    const first = await fetchHistory('?limit=1');
    expect(first.body.page.nextCursor).toBeTruthy();
    const second = await fetchHistory(`?limit=1&cursor=${first.body.page.nextCursor}`);
    expect(second.body.data[0].id).not.toBe(first.body.data[0].id);
    expect((await fetchHistory('', who('client-one'))).status).toBe(403);
    for (const query of ['?from=2020-01-01', '?limit=101', '?cursor=***']) {
      expect((await fetchHistory(query)).status).toBe(400);
    }
    expect((await request(app).get(path)).status).toBe(401);
    expect((await fetchHistory('', who('cashier'))).status).toBe(200);
    expect((await fetchHistory('', who('admin'))).status).toBe(200);
    expect(result.headers['cache-control']).toBe('no-store');
    expect(await db.auditEvent.count()).toBe(auditCount);
    expect((await get(older.toString(), who('prep'))).status).toBe(404);
  });
  it('cada rol operativo cierra la parte por área y deja LISTO con actor/fecha', async () => {
    for (const name of ['prep', 'cashier', 'admin']) {
      const id = await preparing();
      const part = await partFor(id);
      expect((await get(id.toString(), who('prep'))).status).toBe(200);
      const list = await request(app)
        .get('/api/v1/preparation/orders')
        .set('Cookie', who(name).cookie);
      expect(list.status).toBe(200);
      conform('/api/v1/preparation/orders', 'get', 200, list.body);
      expect(list.body.data.every((o: { status: string }) => o.status === 'EN_PREPARACION')).toBe(
        true,
      );
      const ready = await mutation(
        'post',
        `/api/v1/preparation/parts/${part.id}/ready`,
        who(name),
        {},
      );
      expect(ready.status).toBe(200);
      expect(ready.body.data.order).toMatchObject({
        status: 'LISTO',
        readyAt: now().toISOString(),
      });
      expect(ready.body.data.part).toMatchObject({ status: 'READY', readyAt: now().toISOString() });
      const stored = await db.order.findUniqueOrThrow({ where: { id } });
      expect(stored.readyByEmployeeId?.toString()).toBe(who(name).principal.userId.toString());
      expect(stored.readyAt?.toISOString()).toBe(now().toISOString());
      expect((await get(id.toString(), who('prep'))).status).toBe(404);
      expect((await get(id.toString(), who('cashier'))).body.data.status).toBe('LISTO');
      const after = await request(app)
        .get('/api/v1/preparation/orders')
        .set('Cookie', who(name).cookie);
      expect(after.body.data.some((o: { id: string }) => o.id === id.toString())).toBe(false);
    }
    expect(
      (await request(app).get('/api/v1/preparation/orders').set('Cookie', who('client-one').cookie))
        .status,
    ).toBe(403);
  });
  it('la cola de preparación identifica al cliente registrado y conserva al invitado', async () => {
    const cashierId = who('cashier').principal.userId;
    const openSession = await db.cashSession.findFirst({ where: { closedAt: null } });
    if (openSession === null) {
      await db.cashSession.create({
        data: { employeeId: cashierId, openingAmountCents: 0n },
      });
    } else if (openSession.employeeId !== cashierId) {
      await db.cashSession.update({
        where: { id: openSession.id },
        data: { employeeId: cashierId },
      });
    }
    const registered = await create(
      who('cashier'),
      {
        ...input(),
        customer: { identifier: 'C000501', confirmedName: 'client-one' },
      },
      randomUUID(),
      '/api/v1/cashier/orders',
    );
    const invited = await create(
      who('cashier'),
      { ...input(), guestName: 'Ana' },
      randomUUID(),
      '/api/v1/cashier/orders',
    );
    expect(registered.status).toBe(201);
    expect(invited.status).toBe(201);
    const registeredId = BigInt(registered.body.data.id);
    const invitedId = BigInt(invited.body.data.id);
    await db.order.updateMany({
      where: { id: { in: [registeredId, invitedId] } },
      data: { status: 'EN_PREPARACION', paidAt: now() },
    });

    const list = await request(app)
      .get('/api/v1/preparation/orders')
      .set('Cookie', who('prep').cookie);
    expect(list.status).toBe(200);
    conform('/api/v1/preparation/orders', 'get', 200, list.body);
    const summaries = new Map(list.body.data.map((order: { id: string }) => [order.id, order]));
    expect(summaries.get(registeredId.toString())).toMatchObject({
      customerId: who('client-one').principal.userId.toString(),
      customerName: 'client-one',
      guestName: null,
    });
    expect(summaries.get(invitedId.toString())).toMatchObject({
      customerId: null,
      customerName: null,
      guestName: 'Ana',
    });

    const customerId = who('client-one').principal.userId;
    try {
      await db.user.update({ where: { id: customerId }, data: { name: 'Nombre actualizado' } });
      const after = await request(app)
        .get('/api/v1/preparation/orders')
        .set('Cookie', who('prep').cookie);
      expect(after.status).toBe(200);
      expect(
        after.body.data.find((order: { id: string }) => order.id === registeredId.toString())
          .customerName,
      ).toBe('client-one');
    } finally {
      await db.user.update({ where: { id: customerId }, data: { name: 'client-one' } });
    }
  });
  it('cierre de parte concurrente es idempotente; pendientes/expiradas rechazadas', async () => {
    const id = await preparing();
    const part = await partFor(id);
    const path = `/api/v1/preparation/parts/${part.id}/ready`;
    const results = await Promise.all(
      ['prep', 'cashier'].map((name) => mutation('post', path, who(name), {})),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(
      results.every(
        (r) =>
          r.body.data.part.readyAt === results[0]!.body.data.part.readyAt &&
          r.body.data.order.readyAt === results[0]!.body.data.order.readyAt,
      ),
    ).toBe(true);
    expect(
      await db.auditEvent.count({ where: { action: 'ORDER_READY', reason: `Orden ${id}` } }),
    ).toBe(1);
    const pending = await create(guest());
    const pendingPart = await partFor(BigInt(pending.body.data.id));
    const pendingPath = `/api/v1/preparation/parts/${pendingPart.id}/ready`;
    expect((await mutation('post', pendingPath, who('client-one'), {})).status).toBe(403);
    expect((await mutation('post', pendingPath, who('prep'), {})).status).toBe(409);
    await db.order.update({
      where: { id: BigInt(pending.body.data.id) },
      data: { status: 'EXPIRADA', expiredAt: now() },
    });
    expect((await mutation('post', pendingPath, who('prep'), {})).status).toBe(409);
    expect((await mutation('post', path, who('admin'), { status: 'LISTO' })).status).toBe(400);
    const corrupt = await create(guest());
    await db.order.update({
      where: { id: BigInt(corrupt.body.data.id) },
      data: { status: 'EN_PREPARACION' },
    });
    const corruptPart = await partFor(BigInt(corrupt.body.data.id));
    expect(
      (await mutation('post', `/api/v1/preparation/parts/${corruptPart.id}/ready`, who('prep'), {}))
        .status,
    ).toBe(409);
  });
  it('paginación conserva microsegundos y rechaza cursores de otro alcance', async () => {
    const first = await preparing(),
      second = await preparing();
    await db.$executeRaw`UPDATE orders SET created_at='2026-01-01T00:00:00.123456Z'::timestamptz WHERE id=${first}`;
    await db.$executeRaw`UPDATE orders SET created_at='2026-01-01T00:00:00.123457Z'::timestamptz WHERE id=${second}`;
    const list = await request(app)
      .get('/api/v1/preparation/orders?limit=1')
      .set('Cookie', who('prep').cookie);
    expect(list.body.data[0].id).toBe(first.toString());
    const cursor = list.body.page.nextCursor;
    expect(decodeCursor(cursor, 'preparation-orders', 'EN_PREPARACION')!.createdAt).toBe(
      '2026-01-01T00:00:00.123456Z',
    );
    const next = await request(app)
      .get(`/api/v1/preparation/orders?limit=1&cursor=${cursor}`)
      .set('Cookie', who('prep').cookie);
    expect(next.body.data[0].id).toBe(second.toString());
    const foreign = Buffer.from(
      JSON.stringify({
        version: 1,
        scope: 'products',
        filters: 'EN_PREPARACION',
        id: '1',
        createdAt: '2026-01-01T00:00:00.123456Z',
      }),
    ).toString('base64url');
    for (const query of ['limit=101', 'status=LISTO', 'cursor=***', `cursor=${foreign}`])
      expect(
        (
          await request(app)
            .get(`/api/v1/preparation/orders?${query}`)
            .set('Cookie', who('prep').cookie)
        ).status,
      ).toBe(400);
  });
  it('admin lista órdenes con filtros, cursor y sin datos personales ni escrituras', async () => {
    const cash = await create(guest(), {
      ...input(),
      paymentMethod: 'CASH',
      guestName: 'Ana',
    });
    const stripe = await create(guest(), { ...input(), paymentMethod: 'STRIPE' });
    const open = await db.cashSession.findFirst({ where: { closedAt: null } });
    if (open)
      await db.cashSession.update({
        where: { id: open.id },
        data: { employeeId: who('cashier').principal.userId },
      });
    else
      await db.cashSession.create({
        data: {
          employeeId: who('cashier').principal.userId,
          openingAmountCents: 0n,
          openedAt: now(),
        },
      });
    const cashier = await create(who('cashier'), input(), randomUUID(), '/api/v1/cashier/orders');
    for (const [response, status] of [
      [cash, 'EN_PREPARACION'],
      [stripe, 'EXPIRADA'],
    ] as const)
      await db.order.update({
        where: { id: BigInt(response.body.data.id) },
        data: { status, ...(status === 'EN_PREPARACION' ? { paidAt: now() } : {}) },
      });
    const counts = [await db.order.count(), await db.payment.count(), await db.sale.count()];
    const from = new Date(clock - 3600000).toISOString(),
      to = new Date(clock + 3600000).toISOString(),
      query = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    const list = await request(app)
      .get(`/api/v1/admin/orders?${query}&limit=2`)
      .set('Cookie', who('admin').cookie);
    expect(list.status).toBe(200);
    expect(list.headers['cache-control']).toBe('no-store');
    expect(list.headers['referrer-policy']).toBe('no-referrer');
    conform('/api/v1/admin/orders', 'get', 200, list.body);
    expect(list.body.data).toHaveLength(2);
    expect(list.body.page.limit).toBe(2);
    expect(list.body.page.nextCursor).toEqual(expect.any(String));
    for (const order of list.body.data) {
      expect(Object.keys(order)).toEqual([
        'id',
        'folio',
        'source',
        'status',
        'paymentMethod',
        'totalCents',
        'customerId',
        'customerName',
        'guestName',
        'paymentExpiresAt',
        'paidAt',
        'readyAt',
        'createdAt',
      ]);
      expect(order).not.toHaveProperty('items');
    }
    const next = await request(app)
      .get(`/api/v1/admin/orders?${query}&limit=2&cursor=${list.body.page.nextCursor}`)
      .set('Cookie', who('admin').cookie);
    expect(next.status).toBe(200);
    expect(next.body.data.map((order: { id: string }) => order.id)).not.toContain(
      list.body.data[0].id,
    );
    const cashOnly = await request(app)
      .get(`/api/v1/admin/orders?${query}&method=CASH&status=PENDIENTE_PAGO`)
      .set('Cookie', who('admin').cookie);
    expect(cashOnly.status).toBe(200);
    expect(
      cashOnly.body.data.every(
        (order: { paymentMethod: string; status: string }) =>
          order.paymentMethod === 'CASH' && order.status === 'PENDIENTE_PAGO',
      ),
    ).toBe(true);
    const cashierSource = await request(app)
      .get(`/api/v1/admin/orders?${query}&source=CASHIER`)
      .set('Cookie', who('admin').cookie);
    expect(cashierSource.status).toBe(200);
    expect(cashierSource.body.data[0].id).toBe(cashier.body.data.id);
    expect([await db.order.count(), await db.payment.count(), await db.sale.count()]).toEqual(
      counts,
    );
  });
  it('conserva microsegundos y límites semiabiertos en el listado administrativo', async () => {
    const ids: bigint[] = [];
    for (const value of ['123456', '123457', '123458']) {
      const created = await create(guest(), input());
      ids.push(BigInt(created.body.data.id));
      await db.$executeRaw`UPDATE orders SET created_at=${`2030-01-01T00:00:00.${value}Z`}::timestamptz WHERE id=${ids.at(-1)!}`;
    }
    const [firstId, secondId, thirdId] = ids;
    if (!firstId || !secondId || !thirdId) throw new Error('Faltan fixtures de microsegundos');
    const from = '2030-01-01T00:00:00.123456Z',
      to = '2030-01-01T00:00:00.123459Z',
      query = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&limit=1`;
    const first = await request(app)
      .get(`/api/v1/admin/orders?${query}`)
      .set('Cookie', who('admin').cookie);
    expect(first.status).toBe(200);
    expect(first.body.data[0].id).toBe(thirdId.toString());
    const second = await request(app)
      .get(`/api/v1/admin/orders?${query}&cursor=${first.body.page.nextCursor}`)
      .set('Cookie', who('admin').cookie);
    expect(second.body.data[0].id).toBe(secondId.toString());
    const third = await request(app)
      .get(`/api/v1/admin/orders?${query}&cursor=${second.body.page.nextCursor}`)
      .set('Cookie', who('admin').cookie);
    expect(third.body.data[0].id).toBe(firstId.toString());
    expect(third.body.page.nextCursor).toBeNull();
    const exclusive = await request(app)
      .get(
        `/api/v1/admin/orders?from=${encodeURIComponent(from)}&to=${encodeURIComponent('2030-01-01T00:00:00.123458Z')}&limit=100`,
      )
      .set('Cookie', who('admin').cookie);
    expect(exclusive.body.data.map((order: { id: string }) => order.id)).toEqual([
      secondId.toString(),
      firstId.toString(),
    ]);
  });
  it('rechaza listado administrativo inválido, ajeno o de otro alcance', async () => {
    const from = new Date(clock - 3600000).toISOString(),
      to = new Date(clock + 3600000).toISOString(),
      query = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    expect(
      (await request(app).get('/api/v1/admin/orders').set('Cookie', who('admin').cookie)).status,
    ).toBe(400);
    for (const suffix of [
      'from=2026-01-01T00%3A00%3A00.000Z&to=2027-01-03T00%3A00%3A00.000Z',
      `${query}&status=LISTO&status=EXPIRADA`,
      `${query}&extra=1`,
      `${query}&limit=101`,
      `${query}&cursor=***`,
      'from=2026-01-01T00%3A00%3A00.1234567Z&to=2026-01-02T00%3A00%3A00.000000Z',
    ])
      expect(
        (
          await request(app)
            .get(`/api/v1/admin/orders?${suffix}`)
            .set('Cookie', who('admin').cookie)
        ).status,
      ).toBe(400);
    const foreign = Buffer.from(
      JSON.stringify({
        version: 1,
        scope: 'preparation-orders',
        filters: 'EN_PREPARACION',
        id: '1',
        createdAt: '2026-01-01T00:00:00.123456Z',
      }),
    ).toString('base64url');
    expect(
      (
        await request(app)
          .get(`/api/v1/admin/orders?${query}&cursor=${foreign}`)
          .set('Cookie', who('admin').cookie)
      ).status,
    ).toBe(400);
    const forbidden = await request(app)
      .get(`/api/v1/admin/orders?${query}`)
      .set('Cookie', who('cashier').cookie);
    expect(forbidden.status).toBe(403);
    expect(forbidden.headers['cache-control']).toBe('no-store');
    expect(forbidden.headers['referrer-policy']).toBe('no-referrer');
    const anonymous = await request(app).get(`/api/v1/admin/orders?${query}`);
    expect(anonymous.status).toBe(401);
    expect(anonymous.headers['cache-control']).toBe('no-store');
    expect(anonymous.headers['referrer-policy']).toBe('no-referrer');
  });
  it('sesión revocada/inactiva y permisos vigentes se revalidan antes de mutar', async () => {
    await identity('revoked', 'CAJERO');
    const actor = who('revoked');
    await db.authSession.update({
      where: { id: actor.principal.sessionId },
      data: { revokedAt: now() },
    });
    expect((await create(actor, input(), randomUUID(), '/api/v1/cashier/orders')).status).toBe(401);
    await expect(
      service.create(
        'CASHIER',
        actor.principal,
        { paymentMethod: 'CASH', items: [{ productId: water, quantity: 1, optionValueIds: [] }] },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 401 });
    await db.authSession.update({
      where: { id: actor.principal.sessionId },
      data: { revokedAt: null },
    });
    await db.user.update({ where: { id: actor.principal.userId }, data: { isActive: false } });
    expect((await create(actor, input(), randomUUID(), '/api/v1/cashier/orders')).status).toBe(401);
    await db.user.update({
      where: { id: actor.principal.userId },
      data: {
        isActive: true,
        roleId: (await db.role.findUniqueOrThrow({ where: { name: 'PREPARACION' } })).id,
      },
    });
    await expect(
      service.create(
        'CASHIER',
        actor.principal,
        { paymentMethod: 'CASH', items: [{ productId: water, quantity: 1, optionValueIds: [] }] },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('horario y pausa bloquean altas nuevas sin afectar órdenes ya aceptadas', async () => {
    const key = randomUUID();
    const acceptedBody = { ...input(), guestName: 'Antes del cierre' };
    const accepted = await create(guest(), acceptedBody, key);
    expect(accepted.status).toBe(201);

    await db.storeHour.updateMany({ data: { isOpen: false } });
    const closed = await create(guest(), { ...input(), guestName: 'Después del cierre' });
    expect(closed.status).toBe(409);
    expect(closed.body.code).toBe('STORE_CLOSED');
    const publicStatus = await request(app).get('/api/v1/store/status');
    expect(publicStatus.status).toBe(200);
    expect(publicStatus.body.data).toMatchObject({
      state: 'CLOSED',
      acceptingOrders: false,
      timeZone: 'America/Tijuana',
    });

    const replay = await create(guest(), acceptedBody, key);
    expect(replay.status).toBe(201);
    expect(replay.body.data.id).toBe(accepted.body.data.id);

    await db.storeHour.updateMany({
      data: { isOpen: true, opensAtMinute: 0, closesAtMinute: 1440 },
    });
    const pause = await mutation('patch', '/api/v1/admin/store/pause', who('admin'), {
      paused: true,
      reason: 'Cierre extraordinario de prueba',
    });
    expect(pause.status).toBe(200);
    expect(pause.body.data.isPaused).toBe(true);
    expect((await create(guest(), { ...input(), guestName: 'Pausado' })).status).toBe(409);
    expect((await request(app).get('/api/v1/store/status')).body.data.state).toBe('PAUSED');

    const invalid = await mutation('put', '/api/v1/admin/store/hours', who('admin'), {
      days: [],
    });
    expect(invalid.status).toBe(400);

    const resume = await mutation('patch', '/api/v1/admin/store/pause', who('admin'), {
      paused: false,
    });
    expect(resume.status).toBe(200);
    expect((await create(guest(), { ...input(), guestName: 'Reabierto' })).status).toBe(201);
  });
  it('apariencia: lectura pública, permisos y contraste sin persistir inválidos', async () => {
    const initial = await request(app).get('/api/v1/theme');
    expect(initial.status).toBe(200);
    expect(initial.body.data).toEqual(APPEARANCE_DEFAULTS);

    const adminGet = await request(app)
      .get('/api/v1/admin/store/appearance')
      .set('Cookie', who('admin').cookie);
    expect(adminGet.status).toBe(200);
    expect(adminGet.body.data.colors).toEqual(APPEARANCE_DEFAULTS);

    const forbidden = await request(app)
      .get('/api/v1/admin/store/appearance')
      .set('Cookie', who('cashier').cookie);
    expect(forbidden.status).toBe(403);

    const invalid = await mutation('put', '/api/v1/admin/store/appearance', who('admin'), {
      client: { brand: '#FFF59D', accent: '#F5F5F5' },
      terminal: APPEARANCE_DEFAULTS.terminal,
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe('APPEARANCE_CONTRAST');

    const valid = await mutation('put', '/api/v1/admin/store/appearance', who('admin'), {
      client: { brand: '#1F4D3A', accent: '#E4572E' },
      terminal: { brand: '#141815', accent: '#E4572E' },
    });
    expect(valid.status).toBe(200);
    expect(valid.body.data.client.brand).toBe('#1F4D3A');
    expect((await request(app).get('/api/v1/theme')).body.data.client.brand).toBe('#1F4D3A');
  });
});
