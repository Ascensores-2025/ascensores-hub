-- Una fecha de actualizacion solo se registra despues de crear el registro.
ALTER TABLE cliente ALTER COLUMN fecha_actualizacion DROP NOT NULL, ALTER COLUMN fecha_actualizacion DROP DEFAULT;
ALTER TABLE usuario ALTER COLUMN fecha_actualizacion DROP NOT NULL, ALTER COLUMN fecha_actualizacion DROP DEFAULT;
ALTER TABLE usuario_cliente ALTER COLUMN fecha_actualizacion DROP NOT NULL, ALTER COLUMN fecha_actualizacion DROP DEFAULT;
ALTER TABLE acceso_vista ALTER COLUMN fecha_actualizacion DROP NOT NULL, ALTER COLUMN fecha_actualizacion DROP DEFAULT;
ALTER TABLE sesion ALTER COLUMN fecha_actualizacion DROP NOT NULL, ALTER COLUMN fecha_actualizacion DROP DEFAULT;
