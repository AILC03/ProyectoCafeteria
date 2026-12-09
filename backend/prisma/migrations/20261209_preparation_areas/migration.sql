-- PREP-01: áreas de preparación por categoría. Migración aditiva.
CREATE TYPE "PreparationPartStatus" AS ENUM ('PENDING', 'READY');

CREATE TABLE preparation_areas (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX preparation_areas_name_lower_key ON preparation_areas (lower(name));

ALTER TABLE categories
  ADD COLUMN preparation_area_id BIGINT,
  ADD COLUMN auto_disabled_by_area BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE categories
  ADD CONSTRAINT categories_preparation_area_id_fkey
  FOREIGN KEY (preparation_area_id) REFERENCES preparation_areas(id)
  ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX categories_preparation_area_id_idx ON categories(preparation_area_id);

-- Área Principal inicial y asignación de todas las categorías existentes.
INSERT INTO preparation_areas (name)
SELECT 'Principal'
WHERE NOT EXISTS (
  SELECT 1 FROM preparation_areas WHERE lower(name) = lower('Principal')
);
UPDATE categories
SET preparation_area_id = (
  SELECT id FROM preparation_areas WHERE lower(name) = lower('Principal') LIMIT 1
)
WHERE preparation_area_id IS NULL;

CREATE TABLE order_preparation_parts (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL,
  area_id BIGINT,
  area_name_snapshot VARCHAR(120) NOT NULL,
  status "PreparationPartStatus" NOT NULL DEFAULT 'PENDING',
  ready_at TIMESTAMPTZ(6),
  ready_by_employee_id BIGINT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT order_preparation_parts_order_id_fkey
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT order_preparation_parts_area_id_fkey
    FOREIGN KEY (area_id) REFERENCES preparation_areas(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT order_preparation_parts_ready_by_employee_id_fkey
    FOREIGN KEY (ready_by_employee_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT order_preparation_parts_order_area_uq UNIQUE (order_id, area_name_snapshot)
);
CREATE INDEX order_preparation_parts_order_id_idx ON order_preparation_parts(order_id);
CREATE INDEX order_preparation_parts_area_status_idx ON order_preparation_parts(area_id, status);
CREATE INDEX order_preparation_parts_status_created_idx ON order_preparation_parts(status, created_at);

CREATE TABLE order_preparation_part_items (
  id BIGSERIAL PRIMARY KEY,
  part_id BIGINT NOT NULL,
  order_item_id BIGINT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT order_preparation_part_items_part_id_fkey
    FOREIGN KEY (part_id) REFERENCES order_preparation_parts(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT order_preparation_part_items_order_item_id_fkey
    FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX order_preparation_part_items_part_id_idx ON order_preparation_part_items(part_id);
