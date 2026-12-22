-- Catalogos compartidos por vista; los locales ya fueron autorizados por la aplicacion.
CREATE OR REPLACE FUNCTION filtros_catalogos(vista text, locales integer[])
RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE
    maquinas jsonb := '[]'::jsonb;
    estados jsonb := '[]'::jsonb;
    anios jsonb := '[]'::jsonb;
BEGIN
    IF vista NOT IN ('resumen', 'maquina', 'emergencias', 'preventivos', 'correctivos') THEN
        RAISE EXCEPTION 'Vista de filtros invalida';
    END IF;

    IF vista IN ('maquina', 'preventivos', 'correctivos') THEN
        SELECT COALESCE(jsonb_agg(
            (to_jsonb(m) - 'eliminado') || jsonb_build_object(
                'id', m.id::text, 'codigo', m.unidad, 'nombre', COALESCE(m.alias, m.unidad),
                'ultimo_mantenimiento', CASE WHEN vista = 'maquina' THEN (
                    SELECT MAX(COALESCE(mt.fecha_actualizacion, mt.fecha_creacion))
                    FROM mantenimiento mt WHERE mt.unidad = m.unidad
                    AND mt.tipo_registro IN ('PREVENTIVO', 'CORRECTIVO')
                ) ELSE NULL END
            ) ORDER BY m.id), '[]'::jsonb)
        INTO maquinas FROM maquina m
        WHERE NOT m.eliminado AND m.id_local = ANY(COALESCE(locales, ARRAY[]::integer[]));
    END IF;

    IF vista = 'maquina' THEN
        SELECT COALESCE(jsonb_agg(estado_maquina ORDER BY estado_maquina), '[]'::jsonb)
        INTO estados FROM (
            SELECT DISTINCT estado_maquina FROM maquina
            WHERE NOT eliminado AND id_local = ANY(COALESCE(locales, ARRAY[]::integer[]))
                AND estado_maquina IS NOT NULL AND estado_maquina <> ''
        ) s;
    ELSIF vista IN ('preventivos', 'correctivos') THEN
        SELECT COALESCE(jsonb_agg(estado ORDER BY estado, id_estado_mantenimiento), '[]'::jsonb)
        INTO estados FROM estado_mantenimiento
        WHERE NOT eliminado AND CASE WHEN vista = 'preventivos' THEN es_preventivo ELSE es_correctivo END;
        IF vista = 'preventivos' THEN
            SELECT COALESCE(jsonb_agg(anio ORDER BY anio), '[]'::jsonb) INTO anios FROM (
                SELECT DISTINCT EXTRACT(YEAR FROM fecha_periodo AT TIME ZONE 'America/Lima')::integer AS anio
                FROM vw_preventivos WHERE id_local = ANY(COALESCE(locales, ARRAY[]::integer[]))
                    AND fecha_periodo IS NOT NULL
            ) y;
        ELSE
            SELECT COALESCE(jsonb_agg(anio ORDER BY anio), '[]'::jsonb) INTO anios FROM (
                SELECT DISTINCT EXTRACT(YEAR FROM fecha_periodo AT TIME ZONE 'America/Lima')::integer AS anio
                FROM vw_correctivos WHERE id_local = ANY(COALESCE(locales, ARRAY[]::integer[]))
                    AND fecha_periodo IS NOT NULL
                UNION SELECT EXTRACT(YEAR FROM now() AT TIME ZONE 'America/Lima')::integer
            ) y;
        END IF;
    END IF;
    RETURN jsonb_build_object('maquinas', maquinas, 'estados', estados, 'anios', anios);
END;
$$;
