-- Auditoria de negocio con responsables del registro y sesion opcional del evento.
CREATE TABLE IF NOT EXISTS audit_logs (
    id_audit_log text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    eliminado boolean NOT NULL DEFAULT false,
    id_sesion text REFERENCES sesion(id_sesion),
    fecha_evento timestamptz NOT NULL DEFAULT now(),
    accion text NOT NULL CHECK (btrim(accion) <> ''),
    resultado text NOT NULL CHECK (resultado IN ('permitido', 'denegado', 'error')),
    entidad text CHECK (entidad IS NULL OR btrim(entidad) <> ''),
    id_registro text,
    id_correlacion text NOT NULL CHECK (btrim(id_correlacion) <> ''),
    detalle jsonb
);
CREATE INDEX IF NOT EXISTS ix_audit_logs_id_sesion_fecha_evento ON audit_logs (id_sesion, fecha_evento);
CREATE INDEX IF NOT EXISTS ix_audit_logs_fecha_evento ON audit_logs (fecha_evento);
CREATE INDEX IF NOT EXISTS ix_audit_logs_entidad_registro ON audit_logs (entidad, id_registro);
COMMENT ON TABLE audit_logs IS 'Auditoria de negocio con responsables del registro y sesion opcional del evento.';
COMMENT ON COLUMN audit_logs.id_audit_log IS 'Identificador estable del evento.';
COMMENT ON COLUMN audit_logs.eliminado IS 'Baja logica; false significa vigente. Los eventos se conservan.';
COMMENT ON COLUMN audit_logs.id_sesion IS 'Sesion del actor, opcional para eventos anteriores al ingreso; FK sin cascada.';
COMMENT ON COLUMN audit_logs.fecha_evento IS 'Fecha del evento generada por el servidor.';
COMMENT ON COLUMN audit_logs.accion IS 'Operacion de negocio registrada.';
COMMENT ON COLUMN audit_logs.resultado IS 'Resultado: permitido, denegado o error.';
COMMENT ON COLUMN audit_logs.entidad IS 'Tipo de objeto afectado; referencia descriptiva, no una FK polimorfica.';
COMMENT ON COLUMN audit_logs.id_registro IS 'Identificador descriptivo del objeto afectado.';
COMMENT ON COLUMN audit_logs.id_correlacion IS 'Identificador del servidor para relacionar los eventos de una peticion.';
COMMENT ON COLUMN audit_logs.detalle IS 'Detalle JSON limitado a campos autorizados; excluye credenciales y datos sensibles innecesarios.';
