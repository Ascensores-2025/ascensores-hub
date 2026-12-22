ALTER TABLE rol DROP CONSTRAINT IF EXISTS rol_codigo_check;
ALTER TABLE rol DROP CONSTRAINT IF EXISTS ck_rol_codigo;
COMMENT ON COLUMN rol.codigo IS 'Codigo unico del rol.';
