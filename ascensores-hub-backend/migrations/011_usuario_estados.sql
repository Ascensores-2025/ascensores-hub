-- Actualiza tambien instalaciones existentes sin habilitar cuentas pendientes.
DO $$
DECLARE
    restriccion text;
BEGIN
    FOR restriccion IN
        SELECT conname FROM pg_constraint
        WHERE conrelid = 'usuario'::regclass AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%invitado%'
    LOOP
        EXECUTE format('ALTER TABLE usuario DROP CONSTRAINT %I', restriccion);
    END LOOP;

    UPDATE usuario SET estado = 'inactivo', fecha_actualizacion = now()
    WHERE estado = 'invitado';

    ALTER TABLE usuario ALTER COLUMN estado SET DEFAULT 'inactivo';
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'usuario'::regclass AND conname = 'ck_usuario_estado'
    ) THEN
        ALTER TABLE usuario ADD CONSTRAINT ck_usuario_estado
            CHECK (estado IN ('activo', 'bloqueado', 'inactivo'));
    END IF;
    COMMENT ON COLUMN usuario.estado IS 'Estado de la cuenta: activo, bloqueado o inactivo.';
END;
$$;
