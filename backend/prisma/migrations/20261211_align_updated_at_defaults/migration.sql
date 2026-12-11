-- T30-CORR: alinea defaults de updated_at con Prisma @updatedAt.
-- No cambia tipos ni datos; solo retira defaults del servidor que Prisma no
-- declara y que provocaban deriva entre schema.prisma y las migraciones.
ALTER TABLE preparation_areas ALTER COLUMN updated_at DROP DEFAULT;
ALTER TABLE store_hours ALTER COLUMN updated_at DROP DEFAULT;
ALTER TABLE store_settings ALTER COLUMN updated_at DROP DEFAULT;
