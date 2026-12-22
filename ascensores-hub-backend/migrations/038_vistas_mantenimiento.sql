-- Lectura agregada de preventivos: una fila por mantenimiento.
CREATE OR REPLACE VIEW vw_preventivos AS
SELECT
    m.id_mantenimiento,
    m.numero_registro,
    m.unidad,
    maquina.id AS maquina_pk,
    maquina.id_maquina,
    COALESCE(NULLIF(btrim(maquina.alias), ''), m.unidad) AS maquina,
    local.id_local,
    local.nombre AS local,
    cliente.id_cliente,
    cliente.id AS cliente_id,
    cliente.razon_social AS cliente,
    CASE WHEN contrato.id_contrato IS NOT NULL THEN m.id_contrato END AS id_contrato,
    mp.tipo_mantenimiento,
    m.id_estado_mantenimiento,
    estado.estado,
    m.mecanico AS tecnico,
    m.supervisor,
    m.fecha_creacion,
    mp.fecha_emision,
    mp.fecha_llegada_mant AS fecha_llegada,
    mp.fecha_salida_mant AS fecha_salida,
    mp.fecha_prog_inicio,
    mp.fecha_prog_fin,
    COALESCE(mp.fecha_prog_inicio, m.fecha_creacion) AS fecha_periodo,
    CASE WHEN mp.fecha_prog_inicio IS NULL THEN 'creacion' ELSE 'programada' END
        AS origen_fecha_periodo,
    COALESCE(mp.observacion, mp.tipo_mantenimiento) AS servicio,
    mp.observacion,
    m.nro_tarea_of AS nro_tarea
FROM mantenimiento m
JOIN mantenimiento_preventivo mp USING (id_mantenimiento)
JOIN LATERAL (
    SELECT ma.* FROM maquina ma
    WHERE ma.unidad = m.unidad AND ma.eliminado = false
    ORDER BY ma.id DESC
    LIMIT 1
) maquina ON true
JOIN local ON local.id_local = maquina.id_local AND local.eliminado = false
JOIN cliente ON cliente.id_cliente = local.id_cliente AND cliente.eliminado = false
LEFT JOIN contrato ON contrato.id_contrato = m.id_contrato
    AND contrato.unidad = m.unidad AND contrato.eliminado = false
LEFT JOIN estado_mantenimiento estado
    ON estado.id_estado_mantenimiento = m.id_estado_mantenimiento
    AND estado.eliminado = false AND estado.es_preventivo = true
WHERE m.tipo_registro = 'PREVENTIVO';

-- Lectura agregada de correctivos y su negociación vinculada.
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
LEFT JOIN negociacion s ON s.id_solicitud = mc.id_solicitud AND s.unidad = m.unidad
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

-- Lectura de llamadas con clasificación y estado operativo.
CREATE OR REPLACE VIEW vw_emergencias AS
    SELECT m.id_mantenimiento::text AS id, m.nro_tarea_of::text AS ticket, machine.id::text AS id_maquina,
        m.unidad AS codigo_maquina, machine.alias AS ubicacion_maquina,
        c.id::text AS id_cliente, l.id_local, l.nombre AS locacion, e.fecha_llamada AS fecha,
        COALESCE(NULLIF(btrim(e.tipo_reclamo_final), ''), tr.codigo, 'Sin clasificar') AS tipo,
        COALESCE(g.grupo_elemento_maquina, NULLIF(e.falla_relacionada, ''), 'Sin grupo') AS grupo,
        COALESCE(sg.subgrupo_elemento_maquina, 'Sin subgrupo') AS subgrupo,
        CASE WHEN s.id_estado_mantenimiento = 1 THEN 'Pendiente'
             WHEN s.id_estado_mantenimiento = 23 THEN 'Rechazado'
             WHEN e.fecha_solucion IS NOT NULL OR e.fecha_salida IS NOT NULL THEN 'Resuelta'
             WHEN e.fecha_llegada IS NOT NULL THEN 'En atención' ELSE 'Pendiente' END AS estado,
        GREATEST(0, EXTRACT(EPOCH FROM (e.fecha_llegada - e.fecha_llamada)) / 60)::int AS minutos,
        COALESCE(el.elemento, 'Sin elemento') AS elemento_utilizado,
        COALESCE(e.observacion_tecnico, '') AS observacion,
        CASE WHEN s.estado IN ('Operativo', 'Parado', 'Provisional') THEN s.estado
             WHEN machine.estado_maquina IN ('Operativo', 'Parado', 'Provisional') THEN machine.estado_maquina
             ELSE 'Operativo' END AS estado_operativo,
        e.descripcion_reclamo AS reclamo, m.mecanico AS mecanico_emergencia,
        COALESCE(NULLIF(btrim(e.tipo_reclamo_final), ''), tr.codigo) AS tipo_reclamo_final,
        s.id_estado_mantenimiento, s.estado AS estado_catalogo,
        COALESCE(e.id_estado_llamada, s.id_estado_mantenimiento) AS id_estado_llamada
    FROM emergencia e
    JOIN mantenimiento m USING (id_mantenimiento)
    JOIN LATERAL (
        SELECT ma.id, ma.alias, ma.id_local, ma.estado_maquina FROM maquina ma
        WHERE ma.unidad = m.unidad AND NOT ma.eliminado ORDER BY ma.id DESC LIMIT 1
    ) machine ON true
    JOIN local l ON l.id_local = machine.id_local
    JOIN cliente c ON c.id_cliente = l.id_cliente
    LEFT JOIN estado_mantenimiento s ON s.id_estado_mantenimiento = COALESCE(e.id_estado_llamada, m.id_estado_mantenimiento)
        AND s.es_llamada AND NOT s.eliminado
    LEFT JOIN tipo_reclamo tr ON tr.id_tipo_reclamo = e.id_tipo_reclamo
    LEFT JOIN elemento_maquina el ON el.id_elemento_maquina = e.id_elemento_maquina AND NOT el.eliminado
    LEFT JOIN subgrupo_elemento_maquina sg ON sg.id_subgrupo_elemento_maquina = el.id_subgrupo_elemento_maquina AND NOT sg.eliminado
    LEFT JOIN grupo_elemento_maquina g ON g.id_grupo_elemento_maquina = sg.id_grupo_elemento_maquina AND NOT g.eliminado
    WHERE NOT l.eliminado AND NOT c.eliminado AND m.tipo_registro = 'EMERGENCIA';

-- El resumen comparte los registros de las tres vistas de actividad.
CREATE OR REPLACE VIEW vw_resumen AS
SELECT id, ticket, id_maquina, id_local, locacion, fecha,
       'Emergencia'::text AS tipo, id_estado_mantenimiento, estado_catalogo AS estado
FROM vw_emergencias
UNION ALL
SELECT id_mantenimiento::text, nro_tarea::text, maquina_pk::text, id_local, local, fecha_periodo,
       'Preventivo', id_estado_mantenimiento, estado
FROM vw_preventivos
UNION ALL
SELECT id_mantenimiento::text, nro_tarea::text, maquina_pk::text, id_local, local, fecha_periodo,
       'Correctivo', id_estado_mantenimiento, estado
FROM vw_correctivos;
