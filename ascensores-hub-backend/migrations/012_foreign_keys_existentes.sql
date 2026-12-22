-- Completa relaciones en tablas ya existentes, sin duplicar FK equivalentes.
DO $$
DECLARE
    relacion record;
BEGIN
    FOR relacion IN
        SELECT * FROM (VALUES
            ('usuario', 'id_rol', 'rol', 'id_rol'),
            ('local', 'id_cliente', 'cliente', 'id_cliente'),
            ('usuario_cliente', 'id_usuario', 'usuario', 'id_usuario'),
            ('usuario_cliente', 'id_cliente', 'cliente', 'id'),
            ('acceso_vista', 'id_usuario_cliente', 'usuario_cliente', 'id_usuario_cliente'),
            ('acceso_vista', 'id_local', 'local', 'id_local'),
            ('acceso_vista', 'id_vista', 'vista', 'id_vista'),
            ('sesion', 'id_usuario', 'usuario', 'id_usuario'),
            ('audit_logs', 'id_sesion', 'sesion', 'id_sesion')
        ) AS relaciones(tabla, columna, destino, clave)
        UNION ALL
        SELECT t, c, 'usuario', 'id_usuario'
        FROM unnest(ARRAY['cliente', 'usuario',
                          'usuario_cliente', 'acceso_vista', 'sesion']) AS t
        CROSS JOIN unnest(ARRAY['id_usuario_creacion', 'id_usuario_actualizacion',
                                'id_usuario_eliminacion']) AS c
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint fk
            JOIN pg_attribute origen ON origen.attrelid = fk.conrelid AND origen.attname = relacion.columna
            JOIN pg_attribute destino ON destino.attrelid = fk.confrelid AND destino.attname = relacion.clave
            WHERE fk.contype = 'f'
              AND fk.conrelid = format('%I.%I', current_schema(), relacion.tabla)::regclass
              AND fk.confrelid = format('%I.%I', current_schema(), relacion.destino)::regclass
              AND fk.conkey = ARRAY[origen.attnum] AND fk.confkey = ARRAY[destino.attnum]
        ) THEN
            EXECUTE format(
                'ALTER TABLE %I.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I.%I (%I)%s',
                current_schema(), relacion.tabla, 'fk_' || relacion.tabla || '_' || relacion.columna,
                relacion.columna, current_schema(), relacion.destino, relacion.clave,
                CASE WHEN relacion.columna LIKE 'id_usuario_%' THEN ' DEFERRABLE INITIALLY DEFERRED' ELSE '' END
            );
        END IF;
    END LOOP;
END;
$$;
