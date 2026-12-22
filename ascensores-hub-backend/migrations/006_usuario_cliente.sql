-- Asignacion unica de un usuario a un cliente, con acceso completo o parcial.
CREATE TABLE IF NOT EXISTS usuario_cliente (
    id_usuario_cliente text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    fecha_actualizacion timestamptz,
    fecha_eliminacion timestamptz,
    id_usuario_creacion text,
    id_usuario_actualizacion text,
    id_usuario_eliminacion text,
    eliminado boolean NOT NULL DEFAULT false,
    id_usuario text NOT NULL REFERENCES usuario(id_usuario),
    id_cliente integer NOT NULL REFERENCES cliente(id),
    tipo_acceso text NOT NULL CHECK (tipo_acceso IN ('completo', 'parcial')),
    permite_exportar boolean NOT NULL DEFAULT false,
    fecha_asignacion timestamptz NOT NULL DEFAULT now(),
    fecha_deshabilitacion timestamptz,
    CHECK (fecha_deshabilitacion IS NULL OR fecha_deshabilitacion >= fecha_asignacion),
    UNIQUE (id_usuario, id_cliente),
    UNIQUE (id_usuario_cliente, id_cliente)
);
CREATE INDEX IF NOT EXISTS ix_usuario_cliente_id_cliente ON usuario_cliente (id_cliente);
COMMENT ON TABLE usuario_cliente IS 'Asignacion unica de un usuario a un cliente, con acceso completo o parcial.';
COMMENT ON COLUMN usuario_cliente.id_usuario_cliente IS 'Identificador estable de la asignacion.';
COMMENT ON COLUMN usuario_cliente.fecha_creacion IS 'Fecha de creacion del registro, generada por el servidor.';
COMMENT ON COLUMN usuario_cliente.fecha_actualizacion IS 'Fecha de la ultima actualizacion; nula hasta la primera modificacion.';
COMMENT ON COLUMN usuario_cliente.fecha_eliminacion IS 'Fecha de baja logica, si aplica.';
COMMENT ON COLUMN usuario_cliente.id_usuario_creacion IS 'Usuario creador; FK a usuario instalada al finalizar las tablas.';
COMMENT ON COLUMN usuario_cliente.id_usuario_actualizacion IS 'Usuario que actualizo el registro; FK a usuario instalada al finalizar las tablas.';
COMMENT ON COLUMN usuario_cliente.id_usuario_eliminacion IS 'Usuario que elimino el registro; FK a usuario instalada al finalizar las tablas.';
COMMENT ON COLUMN usuario_cliente.eliminado IS 'Baja logica; false significa vigente.';
COMMENT ON COLUMN usuario_cliente.id_usuario IS 'Usuario al que se concede el alcance.';
COMMENT ON COLUMN usuario_cliente.id_cliente IS 'Cliente autorizado.';
COMMENT ON COLUMN usuario_cliente.tipo_acceso IS 'Completo permite todo el cliente; parcial requiere detalles en acceso_vista.';
COMMENT ON COLUMN usuario_cliente.permite_exportar IS 'Permiso de exportacion para acceso completo; no amplia permisos parciales.';
COMMENT ON COLUMN usuario_cliente.fecha_asignacion IS 'Fecha de habilitacion de la asignacion.';
COMMENT ON COLUMN usuario_cliente.fecha_deshabilitacion IS 'Fecha de deshabilitacion, si aplica.';
