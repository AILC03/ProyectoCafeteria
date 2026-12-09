import { z } from 'zod';
import { idSchema, pageQuerySchema } from '../../shared/http/pagination.js';

export const preparationAreaId = idSchema.transform(BigInt);
export const preparationPartId = idSchema.transform(BigInt);
export const preparationPartsQuery = pageQuerySchema.extend({ areaId: preparationAreaId }).strict();
export type PreparationPartsQuery = z.infer<typeof preparationPartsQuery>;
