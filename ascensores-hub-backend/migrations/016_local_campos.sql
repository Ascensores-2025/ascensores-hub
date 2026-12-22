-- Amplia locales existentes sin reemplazar filas ni relaciones.
ALTER TABLE local
    ADD COLUMN IF NOT EXISTS edificio text,
    ADD COLUMN IF NOT EXISTS direccion text,
    ADD COLUMN IF NOT EXISTS distrito text,
    ADD COLUMN IF NOT EXISTS provincia text,
    ADD COLUMN IF NOT EXISTS departamento text,
    ADD COLUMN IF NOT EXISTS vendedor text,
    ADD COLUMN IF NOT EXISTS supervisor text,
    ADD COLUMN IF NOT EXISTS pisos integer;

COMMENT ON COLUMN local.edificio IS 'Edificio del local.';
COMMENT ON COLUMN local.direccion IS 'Direccion del local.';
COMMENT ON COLUMN local.distrito IS 'Distrito del local.';
COMMENT ON COLUMN local.provincia IS 'Provincia del local.';
COMMENT ON COLUMN local.departamento IS 'Departamento del local.';
COMMENT ON COLUMN local.vendedor IS 'Vendedor del local.';
COMMENT ON COLUMN local.supervisor IS 'Supervisor del local.';
COMMENT ON COLUMN local.pisos IS 'Cantidad de pisos del local.';
