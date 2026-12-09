import { z } from 'zod';
import {
  parseSalesSeriesInstant,
  SALES_SERIES_MAX_DAY_RANGE_MS,
  SALES_SERIES_MAX_HOUR_RANGE_MS,
  SALES_SERIES_MIN_INSTANT_MS,
} from './sales.validation.js';

const POSITIVE_ID = /^[1-9][0-9]{0,18}$/;

export const REPORT_SECTIONS = [
  'resumen',
  'serie',
  'ventas',
  'productos',
  'categorias',
  'caja',
] as const;

export type ReportSection = (typeof REPORT_SECTIONS)[number];

const reportInstant = z
  .string()
  .refine((value) => Number.isFinite(parseSalesSeriesInstant(value)), {
    message: 'Fecha UTC inválida',
  });

const baseReportFilterSchema = z
  .object({
    from: reportInstant,
    to: reportInstant,
    method: z.enum(['CASH', 'STRIPE']).optional(),
    source: z.enum(['MOBILE', 'CASHIER']).optional(),
    categoryId: z.string().regex(POSITIVE_ID).optional(),
    productId: z.string().regex(POSITIVE_ID).optional(),
    cashierId: z.string().regex(POSITIVE_ID).optional(),
    granularity: z.enum(['hour', 'day']).optional(),
    compare: z.enum(['true', 'false']).optional().default('true'),
  })
  .strict();

function validateReportRange(
  value: { from: string; to: string; granularity?: 'hour' | 'day' },
  context: z.RefinementCtx,
) {
  const from = parseSalesSeriesInstant(value.from);
  const to = parseSalesSeriesInstant(value.to);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return;
  if (from < SALES_SERIES_MIN_INSTANT_MS) {
    context.addIssue({
      code: 'custom',
      message: 'El inicio no puede ser anterior al dominio aceptado',
      path: ['from'],
    });
  }
  if (!(from < to)) {
    context.addIssue({
      code: 'custom',
      message: 'El rango debe ser positivo y exclusivo al final',
      path: ['to'],
    });
  }
  if (to - from > SALES_SERIES_MAX_DAY_RANGE_MS) {
    context.addIssue({
      code: 'custom',
      message: 'El rango supera el máximo de 366 días',
      path: ['to'],
    });
  }
  if (value.granularity === 'hour' && to - from > SALES_SERIES_MAX_HOUR_RANGE_MS) {
    context.addIssue({
      code: 'custom',
      message: 'La granularidad por hora admite como máximo 31 días',
      path: ['granularity'],
    });
  }
}

export const executiveReportQuery = baseReportFilterSchema.superRefine(validateReportRange);

export type ExecutiveReportQuery = z.infer<typeof executiveReportQuery>;

export const executiveReportExportQuery = baseReportFilterSchema
  .extend({
    sections: z.string().max(200).optional(),
    title: z.string().trim().min(1).max(120).optional(),
  })
  .strict()
  .superRefine(validateReportRange);

export type ExecutiveReportExportQuery = z.infer<typeof executiveReportExportQuery>;

export const customersReportQuery = z
  .object({
    from: reportInstant,
    to: reportInstant,
    customerType: z.enum(['registered', 'guest']).optional(),
    source: z.enum(['MOBILE', 'CASHIER']).optional(),
    method: z.enum(['CASH', 'STRIPE']).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict()
  .superRefine(validateReportRange);

export type CustomersReportQuery = z.infer<typeof customersReportQuery>;

export const ordersReportExportQuery = z
  .object({
    from: reportInstant,
    to: reportInstant,
    status: z.enum(['PENDIENTE_PAGO', 'EN_PREPARACION', 'LISTO', 'EXPIRADA']).optional(),
    source: z.enum(['MOBILE', 'CASHIER']).optional(),
    method: z.enum(['CASH', 'STRIPE']).optional(),
  })
  .strict()
  .superRefine(validateReportRange);

export type OrdersReportExportQuery = z.infer<typeof ordersReportExportQuery>;

export const cashReportExportQuery = z
  .object({
    from: reportInstant,
    to: reportInstant,
    status: z.enum(['OPEN', 'CLOSED']).optional(),
    difference: z.enum(['WITH_DIFFERENCE', 'SHORTAGE', 'SURPLUS', 'NONE']).optional(),
  })
  .strict()
  .superRefine(validateReportRange);

export type CashReportExportQuery = z.infer<typeof cashReportExportQuery>;

export function parseReportSections(raw: string | undefined): ReportSection[] {
  if (!raw || raw.trim().length === 0) return [...REPORT_SECTIONS];
  const requested = raw
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part): part is ReportSection =>
      (REPORT_SECTIONS as readonly string[]).includes(part),
    );
  const unique = Array.from(new Set(requested));
  return unique.length > 0 ? unique : [...REPORT_SECTIONS];
}

export function resolveReportGranularity(
  fromMs: number,
  toMs: number,
  requested?: 'hour' | 'day',
): 'hour' | 'day' {
  if (requested === 'hour' && toMs - fromMs <= SALES_SERIES_MAX_HOUR_RANGE_MS) return 'hour';
  if (requested === 'day') return 'day';
  // Auto: por hora hasta 3 días, por día para rangos mayores.
  return toMs - fromMs <= 3 * 24 * 60 * 60 * 1000 ? 'hour' : 'day';
}
