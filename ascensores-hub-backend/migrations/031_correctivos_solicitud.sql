CREATE TABLE IF NOT EXISTS solicitud (
    id_solicitud integer PRIMARY KEY,
    codigo_negocio_bas text,
    numero_solicitud text NOT NULL,
    unidad text NOT NULL,
    estado_solicitud text NOT NULL,
    moneda text,
    precio_venta_final numeric NOT NULL,
    precio_venta_final_dolar numeric NOT NULL,
    valor_venta numeric NOT NULL,
    valor_venta_dolar numeric NOT NULL,
    anio_solicitud integer NOT NULL,
    primera_fecha_autorizacion timestamp NOT NULL,
    fecha_solicitud timestamp NOT NULL,
    fecha_autorizacion timestamp NOT NULL,
    fecha_aceptacion timestamp,
    email_cobran text,
    descripcion text,
    cantidad_certificados integer NOT NULL,
    estado_certificados text NOT NULL
);

DO $$
BEGIN
    IF to_regclass('mantenimiento') IS NOT NULL
       AND to_regclass('mantenimiento_correctivo') IS NOT NULL
       AND to_regclass('maquina') IS NOT NULL
       AND to_regclass('local') IS NOT NULL
       AND to_regclass('cliente') IS NOT NULL
       AND to_regclass('contrato') IS NOT NULL
       AND to_regclass('tipo_correctivo') IS NOT NULL
       AND to_regclass('estado_mantenimiento') IS NOT NULL THEN
        EXECUTE $view$
CREATE OR REPLACE VIEW vw_correctivos AS
SELECT m.id_mantenimiento, m.numero_registro, m.nro_tarea_of AS nro_tarea,
       m.unidad, maquina.id AS maquina_pk, maquina.id_maquina,
       COALESCE(NULLIF(btrim(maquina.alias), ''), m.unidad) AS maquina,
       local.id_local, local.nombre AS local, local.distrito,
       cliente.id AS cliente_id, cliente.id_cliente, cliente.razon_social AS cliente,
       CASE WHEN contrato.id_contrato IS NOT NULL THEN m.id_contrato END AS id_contrato,
       mc.trabajo, mc.observacion, m.id_estado_mantenimiento, estado.estado,
       m.mecanico AS tecnico, m.supervisor, m.fecha_creacion,
       mc.fecha_llegada_correc AS fecha_llegada, mc.fecha_salida_correc AS fecha_salida,
       COALESCE(autorizacion.fecha, mc.fecha_llegada_correc, m.fecha_creacion) AS fecha_periodo,
       CASE WHEN autorizacion.fecha IS NOT NULL THEN 'autorizacion'
            WHEN mc.fecha_llegada_correc IS NOT NULL THEN 'llegada'
            ELSE 'creacion' END AS origen_fecha_periodo,
       tipo.correctivo AS tipo_correctivo,
       s.id_solicitud, s.numero_solicitud, autorizacion.fecha AS fecha_autorizacion
FROM mantenimiento m
JOIN mantenimiento_correctivo mc USING (id_mantenimiento)
LEFT JOIN solicitud s ON s.id_solicitud = mc.id_solicitud AND s.unidad = m.unidad
CROSS JOIN LATERAL (
    SELECT NULLIF(s.fecha_autorizacion, TIMESTAMP '1900-01-01')
        AT TIME ZONE 'America/Lima' AS fecha
) autorizacion
JOIN LATERAL (
    SELECT ma.* FROM maquina ma WHERE ma.unidad = m.unidad AND ma.eliminado = false
    ORDER BY ma.id DESC LIMIT 1
) maquina ON true
JOIN local ON local.id_local = maquina.id_local AND local.eliminado = false
JOIN cliente ON cliente.id_cliente = local.id_cliente AND cliente.eliminado = false
LEFT JOIN contrato ON contrato.id_contrato = m.id_contrato
    AND contrato.unidad = m.unidad AND contrato.eliminado = false
LEFT JOIN tipo_correctivo tipo ON tipo.id_tipo_correctivo = mc.id_tipo_correctivo AND tipo.eliminado = false
LEFT JOIN estado_mantenimiento estado ON estado.id_estado_mantenimiento = m.id_estado_mantenimiento
    AND estado.eliminado = false AND estado.es_correctivo = true
WHERE m.tipo_registro = 'CORRECTIVO';
        $view$;
    END IF;
END $$;
