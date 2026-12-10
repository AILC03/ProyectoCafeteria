-- STORE-HOURS-01: horario semanal, pausa administrativa y bloqueo de pedidos.
-- Migración aditiva; los valores iniciales preservan el funcionamiento 24/7
-- hasta que un administrador configure el horario real.

CREATE TABLE store_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1,
  orders_paused BOOLEAN NOT NULL DEFAULT false,
  orders_paused_at TIMESTAMPTZ(6),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT store_settings_singleton_check CHECK (id = 1)
);

INSERT INTO store_settings (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE store_hours (
  day_of_week SMALLINT PRIMARY KEY,
  is_open BOOLEAN NOT NULL DEFAULT true,
  opens_at_minute SMALLINT NOT NULL DEFAULT 0,
  closes_at_minute SMALLINT NOT NULL DEFAULT 1440,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT store_hours_day_check CHECK (day_of_week BETWEEN 0 AND 6),
  CONSTRAINT store_hours_open_check CHECK (opens_at_minute BETWEEN 0 AND 1439),
  CONSTRAINT store_hours_close_check CHECK (closes_at_minute BETWEEN 1 AND 1440),
  CONSTRAINT store_hours_range_check CHECK (opens_at_minute <> closes_at_minute)
);

INSERT INTO store_hours (day_of_week) VALUES (0), (1), (2), (3), (4), (5), (6)
ON CONFLICT (day_of_week) DO NOTHING;
