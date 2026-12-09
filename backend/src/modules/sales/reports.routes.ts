import { Router, type Response } from 'express';
import { authenticate, authorize } from '../../middleware/authenticate.js';
import type { AuthService } from '../auth/auth.service.js';
import { principal } from '../auth/auth.http.js';
import { privateCashResponse } from '../cash/cash.routes.js';
import { jsonValue } from '../../shared/http/serialization.js';
import { invalidInput } from '../../shared/http/problem.js';
import {
  cashReportExportQuery,
  customersReportQuery,
  executiveReportExportQuery,
  executiveReportQuery,
  ordersReportExportQuery,
} from './reports.validation.js';
import type { ExportedReportFile, ReportsService } from './reports.service.js';

function rejectBody(req: { headers: Record<string, string | string[] | undefined> }) {
  if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] ?? 0)) {
    throw invalidInput();
  }
}

function sendXlsx(res: Response, file: ExportedReportFile) {
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', `attachment; filename="${file.filename}"`);
  res.send(file.body);
}

function sendPdf(res: Response, file: ExportedReportFile) {
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `attachment; filename="${file.filename}"`);
  res.send(file.body);
}

export function reportsRoutes(auth: AuthService, service: ReportsService) {
  const router = Router();
  const access = [
    privateCashResponse,
    authenticate(auth),
    authorize('ADMINISTRADOR', 'GERENTE'),
  ] as const;

  router.get('/admin/reports/workspace', ...access, async (req, res) => {
    rejectBody(req);
    res.json(jsonValue({ data: await service.workspaceCatalogs(principal(res)) }));
  });

  router.get('/admin/reports/filters', ...access, async (req, res) => {
    rejectBody(req);
    res.json(jsonValue({ data: await service.filterOptions(principal(res)) }));
  });

  router.get('/admin/reports/overview', ...access, async (req, res) => {
    rejectBody(req);
    const input = executiveReportQuery.parse(req.query);
    res.json(jsonValue({ data: await service.overview(principal(res), input) }));
  });

  router.get('/admin/reports/export.xlsx', ...access, async (req, res) => {
    rejectBody(req);
    const input = executiveReportExportQuery.parse(req.query);
    sendXlsx(res, await service.exportXlsx(principal(res), input));
  });

  router.get('/admin/reports/export.pdf', ...access, async (req, res) => {
    rejectBody(req);
    const input = executiveReportExportQuery.parse(req.query);
    sendPdf(res, await service.exportPdf(principal(res), input));
  });

  // Apartado: Clientes
  router.get('/admin/reports/customers', ...access, async (req, res) => {
    rejectBody(req);
    const input = customersReportQuery.parse(req.query);
    res.json(jsonValue({ data: await service.customersOverview(principal(res), input) }));
  });

  router.get('/admin/reports/customers/export.xlsx', ...access, async (req, res) => {
    rejectBody(req);
    const input = customersReportQuery.parse(req.query);
    sendXlsx(res, await service.exportCustomersXlsx(principal(res), input));
  });

  router.get('/admin/reports/customers/export.pdf', ...access, async (req, res) => {
    rejectBody(req);
    const input = customersReportQuery.parse(req.query);
    sendPdf(res, await service.exportCustomersPdf(principal(res), input));
  });

  // Apartado: Pedidos
  router.get('/admin/reports/orders', ...access, async (req, res) => {
    rejectBody(req);
    const input = ordersReportExportQuery.parse(req.query);
    res.json(jsonValue({ data: await service.ordersOverview(principal(res), input) }));
  });

  router.get('/admin/reports/orders/export.xlsx', ...access, async (req, res) => {
    rejectBody(req);
    const input = ordersReportExportQuery.parse(req.query);
    sendXlsx(res, await service.exportOrdersXlsx(principal(res), input));
  });

  router.get('/admin/reports/orders/export.pdf', ...access, async (req, res) => {
    rejectBody(req);
    const input = ordersReportExportQuery.parse(req.query);
    sendPdf(res, await service.exportOrdersPdf(principal(res), input));
  });

  // Apartado: Caja
  router.get('/admin/reports/cash/export.xlsx', ...access, async (req, res) => {
    rejectBody(req);
    const input = cashReportExportQuery.parse(req.query);
    sendXlsx(res, await service.exportCashXlsx(principal(res), input));
  });

  router.get('/admin/reports/cash/export.pdf', ...access, async (req, res) => {
    rejectBody(req);
    const input = cashReportExportQuery.parse(req.query);
    sendPdf(res, await service.exportCashPdf(principal(res), input));
  });

  return router;
}
