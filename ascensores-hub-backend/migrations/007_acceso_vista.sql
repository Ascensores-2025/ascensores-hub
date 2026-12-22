-- Detalle de autorizacion por local y vista para una asignacion parcial.
CREATE TABLE IF NOT EXISTS acceso_vista (
    id_acceso_vista text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    eliminado boolean NOT NULL DEFAULT false,
    id_usuario_cliente text NOT NULL REFERENCES usuario_cliente(id_usuario_cliente),
    id_local integer NOT NULL REFERENCES local(id_local),
    id_vista integer NOT NULL REFERENCES vista(id_vista),
    permite_exportar boolean NOT NULL DEFAULT false,
    fecha_asignacion timestamptz NOT NULL DEFAULT now(),
    fecha_deshabilitacion timestamptz,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    fecha_actualizacion timestamptz,
    fecha_eliminacion timestamptz,
    id_usuario_creacion text,
    id_usuario_actualizacion text,
    id_usuario_eliminacion text,
    CHECK (fecha_deshabilitacion IS NULL OR fecha_deshabilitacion >= fecha_asignacion),
    UNIQUE (id_usuario_cliente, id_local, id_vista)
);
CREATE INDEX IF NOT EXISTS ix_acceso_vista_id_local ON acceso_vista (id_local);
CREATE INDEX IF NOT EXISTS ix_acceso_vista_id_vista ON acceso_vista (id_vista);
COMMENT ON TABLE acceso_vista IS 'Detalle de autorizacion por local y vista para una asignacion parcial.';
COMMENT ON COLUMN acceso_vista.id_acceso_vista IS 'Identificador estable del acceso.';
COMMENT ON COLUMN acceso_vista.fecha_creacion IS 'Fecha de creacion del registro, generada por el servidor.';
COMMENT ON COLUMN acceso_vista.fecha_actualizacion IS 'Fecha de la ultima actualizacion; nula hasta la primera modificacion.';
COMMENT ON COLUMN acceso_vista.fecha_eliminacion IS 'Fecha de baja logica, si aplica.';
COMMENT ON COLUMN acceso_vista.id_usuario_creacion IS 'Usuario creador; FK a usuario instalada al finalizar las tablas.';
COMMENT ON COLUMN acceso_vista.id_usuario_actualizacion IS 'Usuario que actualizo el registro; FK a usuario instalada al finalizar las tablas.';
COMMENT ON COLUMN acceso_vista.id_usuario_eliminacion IS 'Usuario que elimino el registro; FK a usuario instalada al finalizar las tablas.';
COMMENT ON COLUMN acceso_vista.eliminado IS 'Baja logica; false significa vigente.';
COMMENT ON COLUMN acceso_vista.id_usuario_cliente IS 'Asignacion parcial a la que pertenece el acceso.';
COMMENT ON COLUMN acceso_vista.id_local IS 'Local autorizado; debe pertenecer al cliente de la asignacion.';
COMMENT ON COLUMN acceso_vista.id_vista IS 'Vista autorizada para ese local.';
COMMENT ON COLUMN acceso_vista.permite_exportar IS 'Permiso de exportacion de esta combinacion local y vista.';
COMMENT ON COLUMN acceso_vista.fecha_asignacion IS 'Fecha de habilitacion del acceso.';
COMMENT ON COLUMN acceso_vista.fecha_deshabilitacion IS 'Fecha de deshabilitacion, si aplica.';
