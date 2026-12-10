-- STORE-APPEARANCE-01: colores globales de Cliente y Terminal.
-- Migración aditiva; conserva la paleta aprobada como valor inicial.

ALTER TABLE store_settings
  ADD COLUMN client_brand_color CHAR(7) NOT NULL DEFAULT '#143D2E',
  ADD COLUMN client_accent_color CHAR(7) NOT NULL DEFAULT '#E4572E',
  ADD COLUMN terminal_brand_color CHAR(7) NOT NULL DEFAULT '#141815',
  ADD COLUMN terminal_accent_color CHAR(7) NOT NULL DEFAULT '#E4572E';

ALTER TABLE store_settings
  ADD CONSTRAINT store_settings_client_brand_color_check CHECK (client_brand_color ~ '^#[0-9A-F]{6}$'),
  ADD CONSTRAINT store_settings_client_accent_color_check CHECK (client_accent_color ~ '^#[0-9A-F]{6}$'),
  ADD CONSTRAINT store_settings_terminal_brand_color_check CHECK (terminal_brand_color ~ '^#[0-9A-F]{6}$'),
  ADD CONSTRAINT store_settings_terminal_accent_color_check CHECK (terminal_accent_color ~ '^#[0-9A-F]{6}$');
