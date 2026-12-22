import pytest
from sqlalchemy import inspect, text
from sqlalchemy.exc import DBAPIError

from scripts.import_data import import_data


def test_all_imports_use_portal_local_ids_and_can_be_repeated(engine):
    schema = inspect(engine).default_schema_name
    with engine.begin() as connection:
        connection.exec_driver_sql("""
            INSERT INTO cliente (id_cliente, numero_documento, razon_social)
            VALUES ('OTRO', 'test-1', 'Otro cliente'), ('C20100047218', 'test-2', 'BCP de prueba');
            INSERT INTO local (id_cliente, nombre, tipo_local) VALUES ('OTRO', 'Previo', 'sede');
        """)
    import_data("todo", engine=engine, schema=schema)
    import_data("todo", engine=engine, schema=schema)
    with engine.connect() as connection:
        assert connection.execute(text("""
            SELECT
                (SELECT count(*) FROM local WHERE id_cliente = 'C20100047218'),
                (SELECT count(*) FROM maquina),
                (SELECT count(*) FROM contrato),
                (SELECT count(*) FROM tipo_mantenimiento),
                (SELECT count(*) FROM estado_mantenimiento),
                (SELECT count(*) FROM tipo_reclamo),
                (SELECT count(*) FROM tipo_falla),
                (SELECT count(*) FROM tipo_correctivo),
                (SELECT count(*) FROM grupo_elemento_maquina),
                (SELECT count(*) FROM subgrupo_elemento_maquina),
                (SELECT count(*) FROM elemento_maquina),
                (SELECT count(*) FROM negociacion)
        """)).one() == (26, 61, 61, 3, 10, 7, 27, 23, 22, 118, 712, 136)
        assert connection.execute(text("""
            SELECT l.id_cliente, l.nombre
            FROM maquina m JOIN local l USING (id_local)
            WHERE m.unidad = '67BX6292'
        """)).one() == ("C20100047218", "SEDE LA MOLINA")


def test_import_all_rolls_back_earlier_catalogs_when_bcp_is_missing(engine):
    with pytest.raises(DBAPIError, match="cliente BCP vigente"):
        import_data("todo", engine=engine, schema=inspect(engine).default_schema_name)
    with engine.connect() as connection:
        assert connection.scalar(text("SELECT count(*) FROM estado_mantenimiento")) == 0
        assert connection.scalar(text("SELECT count(*) FROM tipo_falla")) == 0
        assert connection.scalar(text("SELECT count(*) FROM elemento_maquina")) == 0
