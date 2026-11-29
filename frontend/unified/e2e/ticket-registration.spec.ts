import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const registrationToken = 'a'.repeat(43);
const customer = { id: '3', name: 'Cliente Uno', role: 'CLIENTE', accountType: 'CUSTOMER', mustChangePin: false };
const staff = { id: '2', name: 'Cajero Uno', role: 'CAJERO', accountType: 'STAFF', mustChangePin: false };

type Options = {
  actor?: typeof customer | typeof staff;
  logoutFails?: boolean;
  validate?: 'ok' | 'invalid' | 'used' | 'expired';
  post?: 'ok' | 'used' | 'expired';
};

async function mockRegistration(context: BrowserContext, options: Options = {}) {
  let posts = 0;
  let validations = 0;
  let csrfCalls = 0;
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === '/api/v1/auth/me')
      return options.actor ? json({ data: options.actor }) : json({ code: 'UNAUTHENTICATED' }, 401);
    if (path === '/api/v1/auth/login/customer')
      return json({ data: { csrfToken: 'login-csrf', user: customer } });
    if (path === '/api/v1/auth/refresh') return json({ code: 'UNAUTHENTICATED' }, 401);
    if (path === '/api/v1/auth/logout')
      return options.logoutFails ? json({ code: 'UNAVAILABLE' }, 503) : json({}, 204);
    if (path === '/api/v1/auth/csrf') { csrfCalls += 1; return json({ data: { csrfToken: `csrf-${csrfCalls}` } }); }
    if (path === '/api/v1/customer-registration/ticket/validate') {
      validations += 1;
      if (options.validate === 'invalid') return json({ code: 'REGISTRATION_TOKEN_INVALID' }, 404);
      if (options.validate === 'used') return json({ code: 'REGISTRATION_TOKEN_USED' }, 409);
      if (options.validate === 'expired') return json({ code: 'REGISTRATION_TOKEN_EXPIRED' }, 409);
      return json({ data: { valid: true } });
    }
    if (path === '/api/v1/customer-registration/ticket') {
      posts += 1;
      if (options.post === 'used') return json({ code: 'REGISTRATION_TOKEN_USED' }, 409);
      if (options.post === 'expired') return json({ code: 'REGISTRATION_TOKEN_EXPIRED' }, 409);
      return json({ data: { customer: { customerNumber: 'C000001', name: 'Ana', phone: '+525512345678' } } }, 201);
    }
    if (path === '/api/v1/categories') return json({ data: [], page: { limit: 100, nextCursor: null } });
    if (path === '/api/v1/products') return json({ data: [], page: { limit: 100, nextCursor: null } });
    return json({ code: 'NOT_FOUND' }, 404);
  });
  return { posts: () => posts, validations: () => validations, csrfCalls: () => csrfCalls };
}

async function openRegistration(page: Page, token = registrationToken) {
  await page.goto(`/cliente/registro-ticket#token=${token}`);
  await expect(page.getByRole('button', { name: 'Registrar cuenta' })).toBeVisible();
}

async function fill(page: Page) {
  await page.getByLabel('Nombre').fill('Ana');
  await page.getByLabel('Teléfono').fill('5512345678');
  await page.getByLabel('NIP de 4 dígitos').fill('1234');
}

test.describe('TASK-16 ticket registration', () => {
  test('validates the token with the backend, hides it and removes the fragment', async ({ page, context }) => {
    const api = await mockRegistration(context);
    await openRegistration(page);
    expect(api.validations()).toBe(1);
    await expect(page.getByLabel('Código de registro')).toHaveCount(0);
    expect(page.url()).not.toContain('#');
    expect(page.url()).not.toContain(registrationToken);
    await expect(page.locator('body')).not.toContainText(registrationToken);
  });

  test('creates the account and redirects to the menu with a success notice', async ({ page, context }) => {
    const api = await mockRegistration(context);
    const messages: string[] = [];
    page.on('console', (message) => messages.push(message.text()));
    await openRegistration(page);
    await fill(page);
    await page.getByRole('button', { name: 'Registrar cuenta' }).click();
    await expect(page).toHaveURL(/\/cliente\/menu$/);
    await expect(page.getByText(/Registro exitoso/)).toBeVisible();
    expect(api.posts()).toBe(1);
    expect(page.url()).not.toContain(registrationToken);
    expect(await page.evaluate(() => `${location.hash}|${localStorage.length}|${sessionStorage.length}`)).not.toContain(registrationToken);
    expect(messages.join('\n')).not.toContain(registrationToken);
  });

  test('does not expose the form without a token', async ({ page, context }) => {
    await mockRegistration(context);
    await page.goto('/cliente/registro-ticket');
    await expect(page.getByText(/Abre el enlace del ticket/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Registrar cuenta' })).toHaveCount(0);
    await expect(page.getByLabel('Código de registro')).toHaveCount(0);
  });

  test('denies an invalid token before showing the form', async ({ page, context }) => {
    const api = await mockRegistration(context, { validate: 'invalid' });
    await page.goto(`/cliente/registro-ticket#token=${registrationToken}`);
    await expect(page.getByText(/Este ticket no permite registrar/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Registrar cuenta' })).toHaveCount(0);
    expect(api.posts()).toBe(0);
  });

  test('asks to close an active customer session and then registers', async ({ page, context }) => {
    const api = await mockRegistration(context, { actor: customer });
    await openRegistrationWithSession(page);
    await page.getByRole('button', { name: 'Cerrar sesión para registrar' }).click();
    await page.getByRole('button', { name: 'Cerrar sesión y continuar' }).click();
    await fill(page);
    await page.getByRole('button', { name: 'Registrar cuenta' }).click();
    await expect(page).toHaveURL(/\/cliente\/menu$/);
    await expect(page.getByText(/Registro exitoso/)).toBeVisible();
    expect(api.posts()).toBe(1);
  });

  test('reports a failure after logout without posting', async ({ page, context }) => {
    const api = await mockRegistration(context, { actor: customer, logoutFails: true });
    await openRegistrationWithSession(page);
    await page.getByRole('button', { name: 'Cerrar sesión para registrar' }).click();
    await page.getByRole('button', { name: 'Cerrar sesión y continuar' }).click();
    await expect(page.getByText(/registro no se envió/)).toBeVisible();
    expect(api.posts()).toBe(0);
  });

  test('redirects with the backend resolution when the token was already used', async ({ page, context }) => {
    const api = await mockRegistration(context, { post: 'used' });
    await openRegistration(page);
    await fill(page);
    await page.getByRole('button', { name: 'Registrar cuenta' }).click();
    await expect(page).toHaveURL(/\/cliente\/menu$/);
    await expect(page.getByText(/ya fue utilizado/)).toBeVisible();
    expect(api.posts()).toBe(1);
  });

  test('redirects with the backend resolution when the token expired', async ({ page, context }) => {
    const api = await mockRegistration(context, { post: 'expired' });
    await openRegistration(page);
    await fill(page);
    await page.getByRole('button', { name: 'Registrar cuenta' }).click();
    await expect(page).toHaveURL(/\/cliente\/menu$/);
    await expect(page.getByText(/venció/)).toBeVisible();
    expect(api.posts()).toBe(1);
  });
});

async function openRegistrationWithSession(page: Page) {
  await page.goto(`/cliente/registro-ticket#token=${registrationToken}`);
  await expect(page.getByRole('button', { name: 'Cerrar sesión para registrar' })).toBeVisible();
}
