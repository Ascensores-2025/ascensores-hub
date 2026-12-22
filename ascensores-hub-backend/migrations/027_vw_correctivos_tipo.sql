DO $$
BEGIN
    IF to_regclass('mantenimiento') IS NOT NULL AND to_regclass('mantenimiento_correctivo') IS NOT NULL AND to_regclass('tipo_correctivo') IS NOT NULL AND to_regclass('maquina') IS NOT NULL AND to_regclass('local') IS NOT NULL AND to_regclass('cliente') IS NOT NULL THEN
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
       COALESCE(mc.fecha_llegada_correc, m.fecha_creacion) AS fecha_periodo,
       CASE WHEN mc.fecha_llegada_correc IS NULL THEN 'creacion' ELSE 'llegada' END AS origen_fecha_periodo,
       tipo.correctivo AS tipo_correctivo
FROM mantenimiento m
JOIN mantenimiento_correctivo mc USING (id_mantenimiento)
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
