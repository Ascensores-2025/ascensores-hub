DO $$
BEGIN
    IF to_regclass('emergencia') IS NULL OR to_regclass('elemento_maquina') IS NULL
       OR to_regclass('subgrupo_elemento_maquina') IS NULL OR to_regclass('grupo_elemento_maquina') IS NULL
       OR to_regclass('vw_preventivos') IS NULL OR to_regclass('vw_correctivos') IS NULL THEN
        RETURN;
    END IF;
    IF NOT EXISTS (
        SELECT FROM pg_attribute
        WHERE attrelid = to_regclass('vw_emergencias')
          AND attname = 'id_estado_llamada' AND NOT attisdropped
    ) THEN
    EXECUTE $view$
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
        s.id_estado_mantenimiento, s.estado AS estado_catalogo
    FROM emergencia e
    JOIN mantenimiento m USING (id_mantenimiento)
    JOIN LATERAL (
        SELECT ma.id, ma.alias, ma.id_local, ma.estado_maquina FROM maquina ma
        WHERE ma.unidad = m.unidad AND NOT ma.eliminado ORDER BY ma.id DESC LIMIT 1
    ) machine ON true
    JOIN local l ON l.id_local = machine.id_local
    JOIN cliente c ON c.id_cliente = l.id_cliente
    LEFT JOIN estado_mantenimiento s ON s.id_estado_mantenimiento = m.id_estado_mantenimiento
        AND s.es_llamada AND NOT s.eliminado
    LEFT JOIN tipo_reclamo tr ON tr.id_tipo_reclamo = e.id_tipo_reclamo
    LEFT JOIN elemento_maquina el ON el.id_elemento_maquina = e.id_elemento_maquina AND NOT el.eliminado
    LEFT JOIN subgrupo_elemento_maquina sg ON sg.id_subgrupo_elemento_maquina = el.id_subgrupo_elemento_maquina AND NOT sg.eliminado
    LEFT JOIN grupo_elemento_maquina g ON g.id_grupo_elemento_maquina = sg.id_grupo_elemento_maquina AND NOT g.eliminado
    WHERE NOT l.eliminado AND NOT c.eliminado AND m.tipo_registro = 'EMERGENCIA'
;
    $view$;
    END IF;
    EXECUTE $view$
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
    $view$;
END $$;
