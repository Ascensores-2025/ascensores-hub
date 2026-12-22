-- El despliegue de la cookie revoca las sesiones emitidas con el contrato Bearer.
UPDATE sesion
SET eliminado = true,
    fecha_actualizacion = now(),
    fecha_eliminacion = now(),
    fecha_revocacion = greatest(now(), fecha_inicio),
    motivo_revocacion = 'migracion_cookie_segura',
    id_usuario_actualizacion = NULL,
    id_usuario_eliminacion = NULL
WHERE eliminado IS FALSE AND fecha_revocacion IS NULL;
