-- Maintenance data is loaded separately from the portal security schema.
-- Keep an empty security-only schema migratable; queries/mantenimientos.sql
-- also installs this view after the source tables have been created.
DO $$
BEGIN
    IF to_regclass('mantenimiento') IS NOT NULL
       AND to_regclass('mantenimiento_preventivo') IS NOT NULL
       AND to_regclass('maquina') IS NOT NULL
       AND to_regclass('local') IS NOT NULL
       AND to_regclass('cliente') IS NOT NULL THEN
        EXECUTE $view$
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
            WHERE m.tipo_registro = 'PREVENTIVO'
        $view$;
    END IF;
END $$;
