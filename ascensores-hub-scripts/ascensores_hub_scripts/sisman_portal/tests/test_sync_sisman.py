import unittest
from unittest.mock import MagicMock, patch

import pyodbc

from ascensores_hub_scripts.sisman_portal import cli, emergencias, sync_sisman
from ascensores_hub_scripts.sisman_portal.source import SourceResultError, fetch_procedure_rows
from ascensores_hub_scripts.sisman_portal.sync import failure_details


class SyncSismanTests(unittest.TestCase):
    def test_traduce_las_columnas_del_procedimiento_de_llamadas(self):
        data = dict.fromkeys((*emergencias.PARENT_FIELDS, *emergencias.DETAIL_FIELDS))
        for field in ("numero_registro", "fecha_creacion", "fecha_actualizacion", "fecha_actualizacion_origen"):
            del data[field]
        data.update(
            id_llamada=71, numero_llamada=92, date_create="2025-01-01", date_log="2025-01-02",
            id_elemento_maquina=0, tipo_falla="  ", tipo_reclamo_final=" A ",
        )
        driver = MagicMock()
        cursor = driver.connect.return_value.cursor.return_value
        cursor.description = [(column,) for column in data]
        cursor.__iter__.return_value = iter([tuple(data.values())])

        row, = emergencias.extract_emergencias(driver, "fake", "BCP-POG")

        self.assertEqual((row["id_origen"], row["numero_registro"]), (71, 92))
        self.assertEqual(row["fecha_creacion"], "2025-01-01")
        self.assertEqual(row["fecha_actualizacion"], "2025-01-02")
        self.assertEqual(row["fecha_actualizacion_origen"], "2025-01-02")
        self.assertIsNone(row["id_elemento_maquina"])
        self.assertIsNone(row["tipo_falla"])
        self.assertEqual(row["tipo_reclamo_final"], "A")

    def test_informa_el_permiso_denegado_sin_incluir_el_mensaje_del_driver(self):
        error = pyodbc.ProgrammingError("42000", "EXECUTE permission denied on private object (229)")
        code, detail = failure_details(error, pyodbc)
        self.assertEqual(code, "42000")
        self.assertIn("EXECUTE", detail)
        self.assertNotIn("private object", detail)

    def test_ejecuta_los_cinco_jobs_en_orden_y_propaga_el_codigo(self):
        with patch.object(sync_sisman, "run_jobs", return_value=1) as run_jobs:
            self.assertEqual(sync_sisman.main(), 1)

        run_jobs.assert_called_once()
        jobs, _ = run_jobs.call_args.args
        self.assertEqual(
            [job.target_table for job, _ in jobs],
            [
                "MAQUINA",
                "NEGOCIACION",
                "MANTENIMIENTO_CORRECTIVO",
                "MANTENIMIENTO_PREVENTIVO",
                "EMERGENCIA",
            ],
        )

    def test_envia_el_anio_a_cada_procedimiento_con_historial(self):
        expected = (
            "ASC_SMAN_P_GET_MAQUINA",
            "ASC_SMAN_P_GET_NEGOCIACION",
            "ASC_SMAN_P_GET_CORRECTIVO",
            "ASC_SMAN_P_GET_PREVENTIVO",
            "ASC_SMAN_P_GET_LLAMADA",
        )
        driver = MagicMock()
        cursor = driver.connect.return_value.cursor.return_value
        cursor.description = None
        cursor.nextset.return_value = False
        for (job, _), procedure in zip(sync_sisman.JOBS, expected, strict=True):
            with self.subTest(procedure=procedure):
                with self.assertRaises(SourceResultError):
                    job.extract(driver, "fake", "BCP-POG", 2024)
                if procedure == "ASC_SMAN_P_GET_MAQUINA":
                    cursor.execute.assert_called_with(f"EXEC {procedure} @id_contrato = ?", "BCP-POG")
                else:
                    cursor.execute.assert_called_with(
                        f"EXEC {procedure} @anio = ?, @id_contrato = ?", 2024, "BCP-POG",
                    )

    def test_lee_filas_por_nombre_despues_de_un_resultado_sin_columnas(self):
        driver = MagicMock()
        cursor = driver.connect.return_value.cursor.return_value
        cursor.description = None

        def nextset():
            cursor.description = (("NUMERO_CERTIFICADO",), ("id_certificado_mes",))
            return True

        cursor.nextset.side_effect = nextset
        cursor.__iter__.return_value = iter([("PRE-002", 2)])
        fields = {
            "id_origen": "id_certificado_mes",
            "numero_registro": "numero_certificado",
        }
        result = fetch_procedure_rows(
            driver, "fake", "ASC_SMAN_P_GET_PREVENTIVO", "BCP-POG", fields, anio=2025,
        )
        self.assertEqual(result, [{"id_origen": 2, "numero_registro": "PRE-002"}])
        cursor.nextset.assert_called_once()

    def test_comando_conjunto_propaga_el_anio_del_argumento(self):
        with (
            patch("sys.argv", ["sync_sisman", "--anio", "2024"]),
            patch.object(cli, "load_dotenv"),
            patch.object(cli, "database_schema"),
            patch.object(cli, "create_database_engine"),
            patch.object(cli, "_execute_job", return_value=True) as execute_job,
        ):
            self.assertEqual(sync_sisman.main(), 0)
        self.assertEqual([call.args[-1] for call in execute_job.call_args_list], [2024] * 5)
