-- Conserva el nombre del cliente en la orden sin depender de cambios futuros del usuario.
ALTER TABLE "orders" ADD COLUMN "customer_name_snapshot" VARCHAR(120);

UPDATE "orders" AS o
SET "customer_name_snapshot" = u."name"
FROM "users" AS u
WHERE u."id" = o."customer_id";
