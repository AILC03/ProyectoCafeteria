import { z } from 'zod';
import { parseStoreMinute, type StoreHourRow } from './store.schedule.js';

const openTime = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/);
const closeTime = z.string().regex(/^(?:([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$/);

export const storeHourInput = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    isOpen: z.boolean(),
    opensAt: openTime,
    closesAt: closeTime,
  })
  .strict()
  .transform((value): StoreHourRow => ({
    dayOfWeek: value.dayOfWeek,
    isOpen: value.isOpen,
    opensAtMinute: parseStoreMinute(value.opensAt) ?? 0,
    closesAtMinute: parseStoreMinute(value.closesAt, true) ?? 1440,
  }))
  .refine(
    (value) =>
      !value.isOpen ||
      value.opensAtMinute !== value.closesAtMinute % 1440 ||
      value.closesAtMinute === 1440,
    { message: 'La apertura y el cierre no pueden ser iguales' },
  );

export const storeHoursInput = z
  .object({ days: z.array(storeHourInput).length(7) })
  .strict()
  .superRefine((value, context) => {
    if (new Set(value.days.map((day) => day.dayOfWeek)).size !== 7)
      context.addIssue({
        code: 'custom',
        path: ['days'],
        message: 'Debe incluir exactamente un horario por día',
      });
  });

export const storePauseInput = z
  .object({
    paused: z.boolean(),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict();

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export const appearancePairInput = z.object({ brand: hexColor, accent: hexColor }).strict();

export const appearanceInput = z
  .object({ client: appearancePairInput, terminal: appearancePairInput })
  .strict();
