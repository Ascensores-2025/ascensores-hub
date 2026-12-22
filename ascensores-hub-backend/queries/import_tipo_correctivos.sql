-- Fuente: tipo_correctivos.xlsx, Hoja1, A1:C24 (23 tipos de correctivo).
-- Conserva IDs/codigos y sincroniza la identidad al siguiente ID disponible.
LOCK TABLE tipo_correctivo IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE import_tipo_correctivo ON COMMIT DROP AS
SELECT id_tipo_correctivo, correctivo, codigo, eliminado
FROM tipo_correctivo WITH NO DATA;
INSERT INTO import_tipo_correctivo (id_tipo_correctivo,correctivo,codigo,eliminado) VALUES
    (4682, 'Rep. Mayor', 'CREPA', false),
    (4683, 'Reajuste', 'CREAJ', false),
    (4739, 'Llam. Emergencia', 'CLLAM', false),
    (4741, 'Orden T', 'CORDT', false),
    (4843, 'Rep. Menor', 'CREPM', false),
    (5064, 'Rpt. Reparación', 'REPREP', false),
    (9719, 'Rep. OM', 'CREPOM', false),
    (9720, 'Rep. Mayor Estado', 'CREPAES', false),
    (9721, 'Rep. Menor Estado', 'CREPMES', false),
    (9722, 'Reajuste Estado', 'REPREPES', false),
    (9890, 'Rep. Menor Emergencia', 'CREPMEMER', false),
    (9891, 'Reajuste Emergencia', 'CREAJEMER', false),
    (9892, 'Rep. Mayor Emergencia', 'CREPAEMER', false),
    (9893, 'Inspeccion Ascensor', 'CINSPAS', false),
    (9894, 'Inspeccion Escalera', 'CINSPES', false),
    (10001, 'Inspeccion Ascensor RealP', 'CINSPASRP', false),
    (10002, 'Inspeccion Escalera RealP', 'CINSPESRP', false),
    (10003, 'Rep. Mayor RealP', 'CREPARP', false),
    (10004, 'Rep. Menor RealP', 'CREPMRP', false),
    (10005, 'Reajuste RealP', 'CREAJRP', false),
    (10094, 'Rep. Mayor Emergencia RealP', 'CREPAEMRP', false),
    (10095, 'Rep. Menor Emergencia RealP', 'CREPMEMERRP', false),
    (10096, 'Reajuste Emergencia RealP', 'CREAJEMERRP', false);
DO $$ BEGIN
 IF EXISTS (
   SELECT 1 FROM import_tipo_correctivo s JOIN tipo_correctivo t USING (id_tipo_correctivo)
   WHERE ROW(t.correctivo,t.codigo,t.eliminado) IS DISTINCT FROM ROW(s.correctivo,s.codigo,s.eliminado)
 ) THEN RAISE EXCEPTION 'Hay IDs existentes con datos distintos; se cancela la carga'; END IF;
 IF EXISTS (
   SELECT 1 FROM import_tipo_correctivo s JOIN tipo_correctivo t USING (codigo)
   WHERE t.id_tipo_correctivo <> s.id_tipo_correctivo
 ) THEN RAISE EXCEPTION 'Hay codigos asignados a otro ID; se cancela la carga'; END IF;
END $$;
INSERT INTO tipo_correctivo (id_tipo_correctivo,correctivo,codigo,eliminado)
SELECT s.id_tipo_correctivo,s.correctivo,s.codigo,s.eliminado
FROM import_tipo_correctivo s
WHERE NOT EXISTS (SELECT 1 FROM tipo_correctivo t WHERE t.id_tipo_correctivo=s.id_tipo_correctivo);
DO $$ BEGIN
 IF (SELECT count(*) FROM tipo_correctivo WHERE id_tipo_correctivo IN (SELECT id_tipo_correctivo FROM import_tipo_correctivo)) <> 23
 THEN RAISE EXCEPTION 'No se verificaron los 23 registros'; END IF;
END $$;

-- Avanza la identidad cuando la carga introdujo IDs explicitos.
DO $$
DECLARE
    secuencia regclass := pg_get_serial_sequence('tipo_correctivo', 'id_tipo_correctivo')::regclass;
    maximo bigint := (SELECT max(id_tipo_correctivo) FROM tipo_correctivo);
BEGIN
    IF maximo > COALESCE(pg_sequence_last_value(secuencia), 0) THEN
        EXECUTE format('ALTER SEQUENCE %s RESTART WITH %s', secuencia, maximo + 1);
    END IF;
END $$;
