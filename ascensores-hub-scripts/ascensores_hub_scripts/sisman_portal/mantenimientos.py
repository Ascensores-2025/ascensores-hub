from collections.abc import Callable
from dataclasses import dataclass

from sqlalchemy import text

from .source import DEFAULT_YEAR, SyncDataError, fetch_procedure_rows, validate_identities
from .sync import SyncJob


PARENT_FIELDS = {
    "numero_registro": "numero_certificado",
    "unidad": "unidad",
    "id_contrato": "id_contrato",
    "supervisor": "supervisor",
    "mecanico": "mecanico",
    "subruta": "subruta",
    "ruta": "ruta",
    "id_estado_mantenimiento": "id_estado_certi",
    "nro_tarea_of": "nro_tarea_of",
    "fecha_creacion": "date_create",
    "fecha_actualizacion": "date_log",
}


def qualified(fields, alias):
    """Precede los nombres de columnas con el alias de su tabla."""
    return ", ".join(f"{alias}.{field}" for field in fields)


@dataclass(frozen=True)
class MaintenanceSync:
    """Carga el registro principal de mantenimiento junto con su detalle."""

    source_procedure: str
    source_id: str
    record_type: str
    detail_fields: dict[str, str]
    prepare_detail: Callable | None = None
    table_name: str | None = None
    identity: tuple[str, ...] = ("id_origen",)
    parent_fields: tuple[str, ...] = tuple(PARENT_FIELDS)

    @property
    def detail_table(self):
        """Devuelve la tabla de detalle que corresponde al tipo de mantenimiento."""
        return self.table_name or f"mantenimiento_{self.record_type.lower()}"

    def job(self, lock_key, *, extract=None):
        """Arma el trabajo con su procedimiento, su destino y su bloqueo."""
        return SyncJob(
            self.source_procedure, self.detail_table.upper(), lock_key,
            extract or self.extract, self.apply,
        )

    def extract(self, pyodbc, source_connection, contract, anio=DEFAULT_YEAR):
        """Lee los certificados del contrato desde el año solicitado."""
        fields = {"id_origen": self.source_id, **PARENT_FIELDS, **self.detail_fields}
        return fetch_procedure_rows(
            pyodbc, source_connection, self.source_procedure, contract, fields, anio=anio,
        )

    def apply(self, connection, rows):
        """Escribe el mantenimiento y su detalle directamente en las tablas de destino."""
        if not rows:
            return 0
        validate_identities(rows, *self.identity)

        # La identidad de origen tiene un índice no único en los datos históricos.
        connection.execute(text("LOCK TABLE mantenimiento IN SHARE ROW EXCLUSIVE MODE"))
        identity_filter = " AND ".join(f"m.{field} = :{field}" for field in self.identity)
        find_parent = text(f"""
            SELECT id_mantenimiento,
                   greatest(m.fecha_creacion, m.fecha_actualizacion) >
                   greatest(CAST(:fecha_creacion AS timestamptz),
                            CAST(:fecha_actualizacion AS timestamptz)) AS source_is_older
            FROM mantenimiento AS m
            WHERE m.tipo_registro = :record_type AND {identity_filter}
        """)
        parent_values = {field: f":{field}" for field in self.parent_fields}
        parent_values["unidad"] = "CAST(:unidad AS varchar)"
        parent_values["id_contrato"] = """(
            SELECT c.id_contrato FROM contrato AS c
            WHERE c.id_contrato = :id_contrato AND c.unidad = CAST(:unidad AS varchar)
        )"""
        insert_parent = text(f"""
            INSERT INTO mantenimiento (tipo_registro, id_origen, {", ".join(self.parent_fields)})
            VALUES (:record_type, :id_origen, {", ".join(parent_values.values())})
            RETURNING id_mantenimiento
        """)
        changes = tuple(field for field in self.parent_fields if field not in self.identity)
        assignments = ", ".join(f"{field} = {parent_values[field]}" for field in changes)
        replacements = ", ".join(parent_values[field] for field in changes)
        update_parent = text(f"""
            UPDATE mantenimiento AS m SET {assignments}
            WHERE m.id_mantenimiento = :id_mantenimiento
              AND ROW({qualified(changes, "m")}) IS DISTINCT FROM ROW({replacements})
        """)
        detail_values = ", ".join(f":{field}" for field in self.detail_fields)
        detail_assignments = ", ".join(f"{field} = excluded.{field}" for field in self.detail_fields)
        upsert_detail = text(f"""
            INSERT INTO {self.detail_table} AS d (id_mantenimiento, {", ".join(self.detail_fields)})
            VALUES (:id_mantenimiento, {detail_values})
            ON CONFLICT (id_mantenimiento) DO UPDATE SET {detail_assignments}
            WHERE ROW({qualified(self.detail_fields, "d")})
               IS DISTINCT FROM ROW({qualified(self.detail_fields, "excluded")})
        """)

        updated = 0
        for row in rows:
            values = dict(row, record_type=self.record_type)
            parents = connection.execute(find_parent, values).all()
            if len(parents) > 1:
                raise SyncDataError(
                    f"Hay más de un mantenimiento {self.record_type.lower()} "
                    f"para el ID de origen {row['id_origen']}."
                )
            parent = parents[0] if parents else None
            if parent is not None and parent.source_is_older:
                continue

            if self.prepare_detail is not None:
                self.prepare_detail(connection, values)

            if parent is None:
                values["id_mantenimiento"] = connection.scalar(insert_parent, values)
                parent_changed = True
            else:
                values["id_mantenimiento"] = parent.id_mantenimiento
                parent_changed = connection.execute(update_parent, values).rowcount > 0

            detail_changed = connection.execute(upsert_detail, values).rowcount > 0
            updated += int(parent_changed or detail_changed)
        return updated
