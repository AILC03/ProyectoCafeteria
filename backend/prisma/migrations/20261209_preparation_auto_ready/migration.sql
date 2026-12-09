-- PREP-01: el cierre automático no tiene actor humano; conserva fecha y permite actor nulo.
ALTER TABLE orders DROP CONSTRAINT orders_check_3;
ALTER TABLE orders ADD CONSTRAINT orders_check_3
  CHECK (status <> 'LISTO' OR ready_at IS NOT NULL);
