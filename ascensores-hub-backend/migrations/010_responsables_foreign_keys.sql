-- Las tablas se crean antes de enlazar los responsables de auditoría.
-- Las restricciones se comprueban al confirmar la transaccion, sin borrar historia en cascada.
DO $$
DECLARE
    tabla text;
    columna text;
    restriccion text;
BEGIN
    FOREACH tabla IN ARRAY ARRAY[
        'cliente', 'usuario',
        'usuario_cliente', 'acceso_vista', 'sesion'
    ] LOOP
        FOREACH columna IN ARRAY ARRAY[
            'id_usuario_creacion', 'id_usuario_actualizacion', 'id_usuario_eliminacion'
        ] LOOP
            restriccion := 'fk_' || tabla || '_' || columna;
            IF NOT EXISTS (
                SELECT 1 FROM pg_constraint
                WHERE conrelid = format('%I.%I', current_schema(), tabla)::regclass
                  AND conname = restriccion
            ) THEN
                EXECUTE format(
                    'ALTER TABLE %I.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I.usuario(id_usuario) DEFERRABLE INITIALLY DEFERRED',
                    current_schema(), tabla, restriccion, columna, current_schema()
                );
            END IF;
            EXECUTE format(
                'COMMENT ON COLUMN %I.%I.%I IS %L', current_schema(), tabla, columna,
                'Usuario responsable; FK a usuario validada al confirmar la transaccion. NULL para procesos sin actor autenticado.'
            );
        END LOOP;
    END LOOP;
END;
$$;
