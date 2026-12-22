-- Identidad y perfil del usuario; su alcance por cliente se guarda en usuario_cliente.
CREATE TABLE IF NOT EXISTS usuario (
    id_usuario text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    id_rol integer NOT NULL REFERENCES rol(id_rol),
    emisor_identidad text NOT NULL CHECK (btrim(emisor_identidad) <> ''),
    sujeto_identidad text CHECK (sujeto_identidad IS NULL OR btrim(sujeto_identidad) <> ''),
    nombre_usuario text NOT NULL CHECK (btrim(nombre_usuario) <> ''),
    nombre_completo text NOT NULL CHECK (btrim(nombre_completo) <> ''),
    correo text CHECK (correo IS NULL OR btrim(correo) <> ''),
    estado text NOT NULL DEFAULT 'inactivo' CONSTRAINT ck_usuario_estado CHECK (estado IN ('activo', 'bloqueado', 'inactivo')),
    contrasena_hash text,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    fecha_actualizacion timestamptz,
    fecha_eliminacion timestamptz,
    id_usuario_creacion text,
    id_usuario_actualizacion text,
    id_usuario_eliminacion text,
    eliminado boolean NOT NULL DEFAULT false,
    CHECK (estado <> 'activo' OR (emisor_identidad IS NOT NULL AND sujeto_identidad IS NOT NULL)),
    CHECK (emisor_identidad IS DISTINCT FROM 'local' OR estado <> 'activo' OR (contrasena_hash IS NOT NULL AND btrim(contrasena_hash) <> ''))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_usuario_identidad ON usuario (emisor_identidad, sujeto_identidad);
CREATE UNIQUE INDEX IF NOT EXISTS uq_usuario_nombre_usuario_lower ON usuario (lower(nombre_usuario));
CREATE INDEX IF NOT EXISTS ix_usuario_id_rol ON usuario (id_rol);
COMMENT ON TABLE usuario IS 'Identidad y perfil del usuario; su alcance por cliente se guarda en usuario_cliente.';
COMMENT ON COLUMN usuario.id_usuario IS 'Identificador estable del usuario.';
COMMENT ON COLUMN usuario.fecha_creacion IS 'Fecha de creacion del registro, generada por el servidor.';
COMMENT ON COLUMN usuario.fecha_actualizacion IS 'Fecha de la ultima actualizacion; nula hasta la primera modificacion.';
COMMENT ON COLUMN usuario.fecha_eliminacion IS 'Fecha de baja logica, si aplica.';
COMMENT ON COLUMN usuario.id_usuario_creacion IS 'Usuario creador; FK a usuario instalada al finalizar las tablas.';
COMMENT ON COLUMN usuario.id_usuario_actualizacion IS 'Usuario que actualizo el registro; FK a usuario instalada al finalizar las tablas.';
COMMENT ON COLUMN usuario.id_usuario_eliminacion IS 'Usuario que elimino el registro; FK a usuario instalada al finalizar las tablas.';
COMMENT ON COLUMN usuario.eliminado IS 'Baja logica; false significa vigente.';
COMMENT ON COLUMN usuario.id_rol IS 'Rol global del usuario.';
COMMENT ON COLUMN usuario.emisor_identidad IS 'Proveedor de identidad; local en esta etapa.';
COMMENT ON COLUMN usuario.sujeto_identidad IS 'Identificador del usuario dentro del proveedor estable dentro del proveedor.';
COMMENT ON COLUMN usuario.nombre_usuario IS 'Nombre de acceso unico sin distinguir mayusculas y minusculas.';
COMMENT ON COLUMN usuario.nombre_completo IS 'Nombre completo del usuario.';
COMMENT ON COLUMN usuario.correo IS 'Correo de contacto del usuario.';
COMMENT ON COLUMN usuario.estado IS 'Estado de la cuenta: activo, bloqueado o inactivo.';
COMMENT ON COLUMN usuario.contrasena_hash IS 'Hash Argon2 para autenticacion local; nunca contiene la contrasena en claro.';
