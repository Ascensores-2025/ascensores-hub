from sqlalchemy import CheckConstraint, DateTime, ForeignKeyConstraint, UniqueConstraint

from src.models.security import (
    AccesoVista,
    AuditLogs,
    AuditoriaMixin,
    Base,
    Cliente,
    Local,
    Rol,
    Sesion,
    Usuario,
    UsuarioCliente,
    Vista,
)


def test_security_models_map_exact_normalized_tables_and_fields():
    assert set(Base.metadata.tables) >= {
        "rol", "usuario", "usuario_cliente", "vista", "acceso_vista",
        "local", "cliente", "sesion", "audit_logs", "maquina",
    }
    audit = {
        "fecha_creacion", "fecha_actualizacion", "fecha_eliminacion",
        "id_usuario_creacion", "id_usuario_actualizacion", "id_usuario_eliminacion", "eliminado",
    }
    expected = {
        Rol: {"id_rol", "codigo", "nombre"},
        Usuario: {"id_usuario", "id_rol", "emisor_identidad", "sujeto_identidad", "nombre_usuario", "nombre_completo", "correo", "estado", "contrasena_hash"},
        UsuarioCliente: {"id_usuario_cliente", "id_usuario", "id_cliente", "tipo_acceso", "permite_exportar", "fecha_asignacion", "fecha_deshabilitacion"},
        Vista: {"id_vista", "codigo", "nombre"},
        AccesoVista: {"id_acceso_vista", "id_usuario_cliente", "id_local", "id_vista", "permite_exportar", "fecha_asignacion", "fecha_deshabilitacion"},
        Local: {"id_local", "id_cliente", "nombre", "tipo_local", "edificio", "direccion", "distrito", "provincia", "departamento", "vendedor", "supervisor", "pisos"},
        Cliente: {"id", "id_cliente", "numero_documento", "razon_social", "clase_cliente", "documento", "contacto", "correo_contacto", "telefono_contacto", "edificio", "direccion", "distrito", "provincia", "departamento", "estado", "grupo_especial", "linea_negocio", "tipo_contrato", "vendedor"},
        Sesion: {"id_sesion", "id_usuario", "huella_token_sesion", "fecha_inicio", "fecha_ultima_actividad", "fecha_expiracion", "fecha_revocacion", "motivo_revocacion"},
        AuditLogs: {"id_audit_log", "id_sesion", "fecha_evento", "accion", "resultado", "entidad", "id_registro", "id_correlacion", "detalle"},
    }
    for model, names in expected.items():
        assert set(model.__table__.columns.keys()) == names | ({"eliminado"} if model in (Rol, Vista, Local, AuditLogs) else audit)
        assert not {"activo", "estado_usuario", "creado_en", "actualizado_en", "asignado_en", "deshabilitado_en", "iniciada_en", "ultima_actividad_en", "expira_en", "revocada_en", "fecha"} & set(model.__table__.columns.keys())


def test_shared_audit_fields_and_timezone_defaults_are_declared():
    audit_names = {
        "fecha_creacion", "fecha_actualizacion", "fecha_eliminacion",
        "id_usuario_creacion", "id_usuario_actualizacion", "id_usuario_eliminacion", "eliminado",
    }
    assert set(AuditoriaMixin.__annotations__) >= audit_names
    for model in (Usuario, UsuarioCliente, AccesoVista, Cliente, Sesion):
        for name in audit_names:
            assert name in model.__table__.columns
        for column in model.__table__.columns:
            if isinstance(column.type, DateTime):
                assert column.type.timezone
        assert model.__table__.c.fecha_creacion.server_default is not None
        assert model.__table__.c.fecha_actualizacion.server_default is None
        assert model.__table__.c.fecha_actualizacion.nullable
        assert model.__table__.c.eliminado.server_default.arg.text == "false"
        assert not model.__table__.c.eliminado.nullable
    for model in (Rol, Vista, Local, AuditLogs):
        assert model.__table__.c.eliminado.server_default.arg.text == "false"
        assert not model.__table__.c.eliminado.nullable


def test_stamp_accepts_models_without_audit_columns():
    from src.services.row_audit import stamp

    for model in (Rol, Vista, Local, AuditLogs):
        row = stamp(model())
        assert row.eliminado is False


def test_new_row_has_creation_fields_without_update_fields():
    from src.services.row_audit import stamp

    row = stamp(Usuario(), "creator")
    assert row.fecha_creacion is not None
    assert row.id_usuario_creacion == "creator"
    assert row.fecha_actualizacion is None
    assert row.id_usuario_actualizacion is None
    assert Usuario.__table__.c.fecha_actualizacion.nullable
    assert Usuario.__table__.c.fecha_actualizacion.server_default is None


def test_unique_constraints_checks_and_historical_foreign_keys():
    assert any(isinstance(c, UniqueConstraint) and {"id_usuario", "id_cliente"} <= set(c.columns.keys()) for c in UsuarioCliente.__table__.constraints)
    assert any(isinstance(c, UniqueConstraint) and {"id_usuario_cliente", "id_local", "id_vista"} <= set(c.columns.keys()) for c in AccesoVista.__table__.constraints)
    assert any(isinstance(c, CheckConstraint) and "tipo_acceso" in str(c.sqltext) for c in UsuarioCliente.__table__.constraints)
    assert not any(isinstance(c, CheckConstraint) and "tipo_local" in str(c.sqltext) for c in Local.__table__.constraints)
    for model in (Sesion, AuditLogs):
        for constraint in model.__table__.constraints:
            if isinstance(constraint, ForeignKeyConstraint):
                assert all(element.ondelete is None for element in constraint.elements)
    assert any(element.target_fullname == "sesion.id_sesion" for constraint in AuditLogs.__table__.constraints if isinstance(constraint, ForeignKeyConstraint) for element in constraint.elements)
