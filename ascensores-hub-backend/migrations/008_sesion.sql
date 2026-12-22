-- Sesiones del portal con vencimiento y revocacion; se conservan para trazabilidad.
CREATE TABLE IF NOT EXISTS sesion (
    id_sesion text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    fecha_actualizacion timestamptz,
    fecha_eliminacion timestamptz,
    id_usuario_creacion text,
    id_usuario_actualizacion text,
    id_usuario_eliminacion text,
    eliminado boolean NOT NULL DEFAULT false,
    id_usuario text NOT NULL REFERENCES usuario(id_usuario),
    huella_token_sesion text NOT NULL UNIQUE CHECK (btrim(huella_token_sesion) <> ''),
    fecha_inicio timestamptz NOT NULL DEFAULT now(),
    fecha_ultima_actividad timestamptz NOT NULL DEFAULT now(),
    fecha_expiracion timestamptz NOT NULL,
    fecha_revocacion timestamptz,
    motivo_revocacion text,
    CHECK (fecha_ultima_actividad >= fecha_inicio),
    CHECK (fecha_expiracion > fecha_inicio),
    CHECK (fecha_revocacion IS NULL OR fecha_revocacion >= fecha_inicio),
    CHECK (motivo_revocacion IS NULL OR btrim(motivo_revocacion) <> '')
);
CREATE INDEX IF NOT EXISTS ix_sesion_id_usuario ON sesion (id_usuario);
CREATE INDEX IF NOT EXISTS ix_sesion_fecha_expiracion ON sesion (fecha_expiracion);
CREATE INDEX IF NOT EXISTS ix_sesion_fecha_revocacion ON sesion (fecha_revocacion);
COMMENT ON TABLE sesion IS 'Sesiones del portal con vencimiento y revocacion; se conservan para trazabilidad.';
COMMENT ON COLUMN sesion.id_sesion IS 'Referencia interna de la sesion; no es una credencial de autenticacion.';
COMMENT ON COLUMN sesion.fecha_creacion IS 'Fecha de creacion del registro, generada por el servidor.';
COMMENT ON COLUMN sesion.fecha_actualizacion IS 'Fecha de la ultima actualizacion; nula hasta la primera modificacion.';
COMMENT ON COLUMN sesion.fecha_eliminacion IS 'Fecha de baja logica, si aplica; sesiones deben conservarse.';
COMMENT ON COLUMN sesion.id_usuario_creacion IS 'Usuario creador; FK a usuario instalada al finalizar las tablas.';
COMMENT ON COLUMN sesion.id_usuario_actualizacion IS 'Usuario que actualizo el registro; FK a usuario instalada al finalizar las tablas.';
COMMENT ON COLUMN sesion.id_usuario_eliminacion IS 'Usuario que elimino el registro; FK a usuario instalada al finalizar las tablas.';
COMMENT ON COLUMN sesion.eliminado IS 'Baja logica; false significa vigente. No borrar sesiones por cascada.';
COMMENT ON COLUMN sesion.id_usuario IS 'Usuario que inicio la sesion; no se reasigna.';
COMMENT ON COLUMN sesion.huella_token_sesion IS 'Huella SHA-256 unica de la credencial opaca; nunca se guarda el token en claro.';
COMMENT ON COLUMN sesion.fecha_inicio IS 'Fecha de inicio con zona horaria.';
COMMENT ON COLUMN sesion.fecha_ultima_actividad IS 'Ultima interaccion valida; el polling no prolonga la sesion.';
COMMENT ON COLUMN sesion.fecha_expiracion IS 'Limite absoluto de la sesion.';
COMMENT ON COLUMN sesion.fecha_revocacion IS 'Fecha de revocacion; nula mientras no se haya revocado.';
COMMENT ON COLUMN sesion.motivo_revocacion IS 'Motivo de revocacion, por ejemplo cierre, inactividad o bloqueo.';
