-- Catálogos de referencia del portal. Conservan los IDs que usa SISMAN.
LOCK TABLE tipo_mantenimiento, estado_mantenimiento, tipo_reclamo IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE import_tipo_mantenimiento ON COMMIT DROP AS
SELECT id, id_tipo_mantenimiento, tipo_mantenimiento, descripcion, eliminado
FROM tipo_mantenimiento WITH NO DATA;

INSERT INTO import_tipo_mantenimiento VALUES
    (1, '259', 'Escalera - Pasillo', 'Mantenimiento de escaleras mecanicas y pasillos moviles', false),
    (2, '258', 'VVVF', 'Mantenimiento dinamico VVVF', false),
    (3, '257', 'UMV - AC', 'Mantenimiento dinamico UMV - AC', false);

INSERT INTO tipo_mantenimiento (id, id_tipo_mantenimiento, tipo_mantenimiento, descripcion, eliminado)
SELECT id, id_tipo_mantenimiento, tipo_mantenimiento, descripcion, eliminado
FROM import_tipo_mantenimiento
ON CONFLICT (id) DO NOTHING;

CREATE TEMP TABLE import_estado_mantenimiento ON COMMIT DROP AS
SELECT id_estado_mantenimiento, estado, es_llamada, es_correctivo, es_preventivo, eliminado
FROM estado_mantenimiento WITH NO DATA;

INSERT INTO import_estado_mantenimiento VALUES
    (1, 'Pendiente', true, true, true, false),
    (2, 'Operativo', true, false, false, false),
    (3, 'Provisional', true, false, false, false),
    (4, 'Parado', true, false, false, false),
    (23, 'Rechazado', true, true, true, false),
    (24, 'Completado', false, true, true, false),
    (25, 'Observado', false, true, true, false),
    (26, 'Anulado', false, false, true, false),
    (30, 'Firmar por contrato', false, true, true, false),
    (31, 'Regularizar firma', false, false, true, false);

INSERT INTO estado_mantenimiento (id_estado_mantenimiento, estado, es_llamada, es_correctivo, es_preventivo, eliminado)
SELECT id_estado_mantenimiento, estado, es_llamada, es_correctivo, es_preventivo, eliminado
FROM import_estado_mantenimiento
ON CONFLICT (id_estado_mantenimiento) DO NOTHING;

CREATE TEMP TABLE import_tipo_reclamo ON COMMIT DROP AS
SELECT id_tipo_reclamo, codigo, reclamo, eliminado FROM tipo_reclamo WITH NO DATA;

INSERT INTO import_tipo_reclamo VALUES
    (8416, 'AA', 'PERSONAS ATRAPADAS / ANIEGO', false),
    (8417, 'A', 'EQUIPO DETENIDO', false),
    (8418, 'B', 'EQUIPO CON FALLA', false),
    (8419, 'C', 'FALLAS POR TERCEROS', false),
    (8421, 'D', 'RECOJO DE OBJETOS', false),
    (8970, 'R', 'REPROGRAMADO', false),
    (8971, 'O', 'OTROS', false);

INSERT INTO tipo_reclamo (id_tipo_reclamo, codigo, reclamo, eliminado)
SELECT id_tipo_reclamo, codigo, reclamo, eliminado
FROM import_tipo_reclamo
ON CONFLICT (id_tipo_reclamo) DO NOTHING;

DO $$
DECLARE
    catalogo record;
    secuencia regclass;
    maximo bigint;
BEGIN
    IF EXISTS (
        SELECT * FROM import_tipo_mantenimiento
        EXCEPT
        SELECT id, id_tipo_mantenimiento, tipo_mantenimiento, descripcion, eliminado
        FROM tipo_mantenimiento
    ) THEN
        RAISE EXCEPTION 'Hay datos distintos para un ID existente en tipo_mantenimiento';
    END IF;
    IF EXISTS (
        SELECT * FROM import_estado_mantenimiento
        EXCEPT
        SELECT id_estado_mantenimiento, estado, es_llamada, es_correctivo, es_preventivo, eliminado
        FROM estado_mantenimiento
    ) THEN
        RAISE EXCEPTION 'Hay datos distintos para un ID existente en estado_mantenimiento';
    END IF;
    IF EXISTS (
        SELECT * FROM import_tipo_reclamo
        EXCEPT
        SELECT id_tipo_reclamo, codigo, reclamo, eliminado FROM tipo_reclamo
    ) THEN
        RAISE EXCEPTION 'Hay datos distintos para un ID existente en tipo_reclamo';
    END IF;

    FOR catalogo IN
        SELECT * FROM (VALUES
            ('tipo_mantenimiento', 'id'),
            ('estado_mantenimiento', 'id_estado_mantenimiento'),
            ('tipo_reclamo', 'id_tipo_reclamo')
        ) AS catalogos(tabla, clave)
    LOOP
        secuencia := pg_get_serial_sequence(catalogo.tabla, catalogo.clave)::regclass;
        EXECUTE format('SELECT max(%I) FROM %I', catalogo.clave, catalogo.tabla) INTO maximo;
        IF maximo > COALESCE(pg_sequence_last_value(secuencia), 0) THEN
            EXECUTE format('ALTER SEQUENCE %s RESTART WITH %s', secuencia, maximo + 1);
        END IF;
    END LOOP;
END $$;
