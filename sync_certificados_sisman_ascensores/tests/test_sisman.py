from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import MagicMock, patch

from sisman import PREFIJO_ENV, cadena_odbc, consultar_tareas_sisman, leer_configuracion
from sync_certificados_sisman_ascensores import main


class SismanTests(TestCase):
    def test_admite_nombres_sql_del_env_existente_de_desa(self):
        with TemporaryDirectory() as carpeta, patch.dict("os.environ", {}, clear=True):
            env_file = Path(carpeta) / ".env"
            env_file.write_text(
                f"{PREFIJO_ENV}SQL_ODBC_DRIVER=ODBC Driver 18 for SQL Server\n"
                f"{PREFIJO_ENV}SISMAN_SERVER=servidor-desa\n"
                f"{PREFIJO_ENV}SISMAN_DATABASE=sisman\n"
                f"{PREFIJO_ENV}SISMAN_USER=usuario\n"
                f"{PREFIJO_ENV}SISMAN_PASSWORD=ficticia\n"
                f"{PREFIJO_ENV}SISMAN_TRUST_SERVER_CERTIFICATE=yes\n",
                encoding="utf-8",
            )
            cadena = cadena_odbc(leer_configuracion(env_file))
        self.assertIn("SERVER={servidor-desa};DATABASE={sisman};UID={usuario};", cadena)
        self.assertIn("TrustServerCertificate=yes;", cadena)

    def test_consulta_los_tres_procedimientos_y_filtra_el_contrato(self):
        conexion = MagicMock()
        cursores = [MagicMock() for _ in range(6)]
        conexion.cursor.side_effect = cursores
        for cursor, filas in zip(cursores, [
            [("BCP-POG", "000123"), ("OTRO", "987654")],
            [("BCP-POG", 123), ("BCP-POG", "124")],
            [("BCP-POG", None), ("BCP-POG", "ABC-5")],
            [("CLIENTE-02", "000124"), ("BCP-POG", "900")],
            [("CLIENTE-02", 125)],
            [],
        ]):
            cursor.description = [("id_contrato",), ("nro_tarea_of",)]
            cursor.__iter__.return_value = iter(filas)

        with patch("sisman.cadena_odbc", return_value="configuración simulada"), patch(
            "sisman.pyodbc.connect", return_value=conexion
        ) as conectar:
            self.assertEqual(
                consultar_tareas_sisman({}, 2025, ("BCP-POG", "CLIENTE-02")),
                {"123": {"BCP-POG"}, "124": {"BCP-POG", "CLIENTE-02"}, "125": {"CLIENTE-02"}},
            )

        conectar.assert_called_once_with("configuración simulada", timeout=15, readonly=True)
        for contrato, primer_cursor in (("BCP-POG", 0), ("CLIENTE-02", 3)):
            for cursor, nombre in zip(cursores[primer_cursor:], ("LLAMADA", "CORRECTIVO", "PREVENTIVO")):
                cursor.execute.assert_called_once_with(
                    f"EXEC ASC_SMAN_P_GET_{nombre} @anio = ?, @id_contrato = ?", 2025, contrato
                )

    def test_filtra_pdfs_y_conserva_ceros_en_la_clave(self):
        salida = StringIO()
        with TemporaryDirectory() as carpeta, redirect_stdout(salida), patch(
            "sync_certificados_sisman_ascensores.consultar_tareas_sisman",
            return_value={"123": {"BCP-POG"}, "999": {"BCP-POG"}},
        ), patch("sync_certificados_sisman_ascensores.boto3.client") as cliente:
            fixtures = Path(carpeta)
            for nombre in ("000123.pdf", "000124.pdf"):
                (fixtures / nombre).touch()
            tareas = Path(carpeta) / "tareas.txt"
            self.assertEqual(main([
                "--env-file", str(Path(carpeta) / ".env"), "--source-dir", str(fixtures),
                "--dry-run", "--tasks-file", str(tareas),
            ]), 0)
            self.assertEqual(tareas.read_text(encoding="utf-8").splitlines(), ["123", "999"])

        cliente.assert_not_called()
        self.assertIn("'pruebas-bcp/000123.pdf'", salida.getvalue())
        self.assertIn("Ignorado '000124.pdf': sin tarea de los contratos configurados", salida.getvalue())
        self.assertIn("1 tareas sin PDF", salida.getvalue())
