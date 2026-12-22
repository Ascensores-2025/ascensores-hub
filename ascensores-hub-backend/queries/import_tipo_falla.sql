-- Fuente: tipo_falla.xlsx, Hoja1, A1:F28 (27 tipos de falla).
-- Conserva IDs/orden del Excel y sincroniza la identidad al siguiente ID disponible.
LOCK TABLE tipo_falla IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE import_tipo_falla ON COMMIT DROP AS
SELECT id_tipo_falla, falla, orden, fecha_creacion, fecha_actualizacion, eliminado
FROM tipo_falla WITH NO DATA;
INSERT INTO import_tipo_falla VALUES
    (3904, 'Abierto', '01', '2020-02-03 12:42:03.267000+00', '2020-02-03 12:42:03.200000+00', false),
    (3905, 'Deformado', '02', '2020-02-03 12:42:18.480000+00', '2020-02-03 12:42:18.477000+00', false),
    (3906, 'Calentamiento', '03', '2020-02-03 12:42:30.520000+00', '2020-02-03 12:42:30.513000+00', false),
    (3907, 'Carbonizado', '04', '2020-02-03 12:43:21.433000+00', '2020-02-03 12:43:21.423000+00', false),
    (3908, 'Defecto', '05', '2020-02-03 12:43:32.153000+00', '2020-02-03 12:43:32.150000+00', false),
    (3909, 'Defecto Intermitente', '06', '2020-02-03 12:43:47.790000+00', '2020-02-03 12:43:47.740000+00', false),
    (3910, 'Desajustado', '07', '2020-02-03 12:44:03.990000+00', '2020-02-03 12:44:03.987000+00', false),
    (3911, 'Desconectado', '08', '2020-02-03 12:44:15.800000+00', '2020-02-03 12:44:15.797000+00', false),
    (3912, 'En corto', '09', '2020-02-03 12:44:25.970000+00', '2020-02-03 12:44:25.963000+00', false),
    (3913, 'Holgura', '11', '2020-02-03 12:44:52.167000+00', '2020-02-03 12:44:52.160000+00', false),
    (3914, 'Holgura Excesiva', '12', '2020-02-03 12:45:05.593000+00', '2020-02-03 12:45:05.587000+00', false),
    (3915, 'Fuera de posición', '13', '2020-02-03 12:45:21.720000+00', '2020-02-03 12:45:21.713000+00', false),
    (3916, 'Revirada', '14', '2020-02-03 12:45:35.360000+00', '2020-02-03 12:45:35.353000+00', false),
    (3917, 'Escape', '15', '2020-02-03 12:45:45.197000+00', '2020-02-03 12:45:45.193000+00', false),
    (3918, 'Gastado', '16', '2020-02-03 12:45:54.747000+00', '2020-02-03 12:45:54.740000+00', false),
    (3919, 'Interrumpido', '17', '2020-02-03 12:46:10.837000+00', '2020-02-03 12:46:10.827000+00', false),
    (3920, 'Conectado', '18', '2020-02-03 12:46:21.307000+00', '2020-02-03 12:46:21.303000+00', false),
    (3921, 'Otros', '19', '2020-02-03 12:46:31.363000+00', '2020-02-03 12:46:31.360000+00', false),
    (3922, 'Oxidado', '20', '2020-02-03 12:46:40.697000+00', '2020-02-03 12:46:40.687000+00', false),
    (3923, 'Quebrado', '21', '2020-02-03 12:46:59.970000+00', '2020-02-03 12:46:59.937000+00', false),
    (3924, 'Quemado', '22', '2020-02-03 12:47:11.073000+00', '2020-02-03 12:47:11.070000+00', false),
    (3925, 'Ruido', '23', '2020-02-03 12:47:23.673000+00', '2020-02-03 12:47:23.667000+00', false),
    (3926, 'Sin Lubricación', '24', '2020-02-03 12:47:39.673000+00', '2020-02-03 12:47:39.667000+00', false),
    (3927, 'Suelto', '25', '2020-02-03 12:47:49.827000+00', '2020-02-03 12:47:49.813000+00', false),
    (3928, 'Trabado', '26', '2020-02-03 12:47:59.100000+00', '2020-02-03 18:06:52.773000+00', false),
    (3929, 'Fuga', '27', '2020-02-03 12:48:11.870000+00', '2020-02-03 12:48:11.850000+00', false),
    (4218, 'Fallando', '10', '2020-02-04 09:07:06.287000+00', '2020-02-04 09:07:06.237000+00', false);
DO $$ BEGIN
 IF EXISTS (
   SELECT 1 FROM import_tipo_falla s JOIN tipo_falla t USING (id_tipo_falla)
   WHERE ROW(t.falla,t.orden,t.fecha_creacion,t.fecha_actualizacion,t.eliminado)
     IS DISTINCT FROM ROW(s.falla,s.orden,s.fecha_creacion,s.fecha_actualizacion,s.eliminado)
 ) THEN RAISE EXCEPTION 'Hay IDs de tipo_falla existentes con datos distintos; se cancela'; END IF;
END $$;
INSERT INTO tipo_falla (id_tipo_falla,falla,orden,fecha_creacion,fecha_actualizacion,eliminado)
SELECT s.id_tipo_falla,s.falla,s.orden,s.fecha_creacion,s.fecha_actualizacion,s.eliminado
FROM import_tipo_falla s
WHERE NOT EXISTS (SELECT 1 FROM tipo_falla t WHERE t.id_tipo_falla=s.id_tipo_falla);
DO $$ BEGIN
 IF (SELECT count(*) FROM tipo_falla WHERE id_tipo_falla IN (SELECT id_tipo_falla FROM import_tipo_falla)) <> 27
 THEN RAISE EXCEPTION 'No se verificaron los 27 registros'; END IF;
END $$;

-- Avanza la identidad cuando la carga introdujo IDs explicitos.
DO $$
DECLARE
    secuencia regclass := pg_get_serial_sequence('tipo_falla', 'id_tipo_falla')::regclass;
    maximo bigint := (SELECT max(id_tipo_falla) FROM tipo_falla);
BEGIN
    IF maximo > COALESCE(pg_sequence_last_value(secuencia), 0) THEN
        EXECUTE format('ALTER SEQUENCE %s RESTART WITH %s', secuencia, maximo + 1);
    END IF;
END $$;
