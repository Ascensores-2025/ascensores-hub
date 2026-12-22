from contextlib import closing, redirect_stderr, redirect_stdout
import io
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import boto3
from botocore import UNSIGNED
from botocore.config import Config
from botocore.stub import ANY, Stubber

from sync_certificados_sisman_ascensores import PREFIJO_ENV, main


class SyncCertificadosSismanAscensoresTests(unittest.TestCase):
    def setUp(self):
        self.fixtures = Path(self.enterContext(TemporaryDirectory()))
        for nombre in ("000123.pdf", "000124.pdf", "987654.pdf"):
            (self.fixtures / nombre).write_bytes(b"%PDF-1.4\n" + nombre.encode("ascii"))

    def ejecutar(self, carpeta, *argumentos):
        stdout = io.StringIO()
        stderr = io.StringIO()
        with TemporaryDirectory() as config, redirect_stdout(stdout), redirect_stderr(stderr):
            codigo = main(["--env-file", str(Path(config) / ".env"), "--source-dir", str(carpeta), *argumentos])
        return codigo, stdout.getvalue(), stderr.getvalue()

    def test_simula_sin_cliente_aws(self):
        with patch.dict(os.environ, {}, clear=True), patch("boto3.client") as cliente:
            codigo, salida, errores = self.ejecutar(self.fixtures, "--dry-run", "--offline")

        cliente.assert_not_called()
        self.assertEqual(codigo, 0)
        self.assertEqual(errores, "")
        for nombre in ("000123.pdf", "000124.pdf", "987654.pdf"):
            self.assertIn(f"{nombre!r} -> 'pruebas-bcp/{nombre}'", salida)
        self.assertIn("subidos=0, omitidos=0, fallidos=0, simulados=3", salida)

    def test_informa_archivos_ignorados_y_admite_extension_en_mayusculas(self):
        with TemporaryDirectory() as carpeta, patch.dict(os.environ, {}, clear=True):
            raiz = Path(carpeta)
            for nombre in ("0005.PDF", "informe.pdf", "123.txt"):
                (raiz / nombre).touch()
            codigo, salida, errores = self.ejecutar(raiz, "--dry-run", "--offline", "--prefix", "lote/bcp")

        self.assertEqual(codigo, 0)
        self.assertEqual(errores, "")
        self.assertIn("'0005.PDF' -> 'lote/bcp/0005.pdf'", salida)
        self.assertIn("Ignorado 'informe.pdf'", salida)
        self.assertIn("Ignorado '123.txt'", salida)
        self.assertIn("omitidos=2, fallidos=0, simulados=1", salida)

    def test_subida_condicional_omite_412_y_reporta_409_como_fallo(self):
        entorno = {
            "AWS_CONFIG_FILE": os.devnull,
            "AWS_SHARED_CREDENTIALS_FILE": os.devnull,
            "AWS_EC2_METADATA_DISABLED": "true",
            "BCP_S3_BUCKET": "bucket-ficticio",
            "BCP_S3_REGION": "us-east-1",
            "BCP_S3_PREFIX": "operaciones/bcp/",
        }
        originales = {archivo.name: archivo.read_bytes() for archivo in self.fixtures.glob("*.pdf")}

        def verificar_pdf(params, **kwargs):
            nombre = params["Key"].rsplit("/", 1)[1]
            self.assertEqual(params["Body"].read(), originales[nombre])
            params["Body"].seek(0)

        with patch.dict(os.environ, entorno, clear=True):
            cliente = boto3.session.Session().client(
                "s3", region_name="us-west-2", config=Config(signature_version=UNSIGNED)
            )
            with closing(cliente) as s3:
                s3.meta.events.register_first("before-parameter-build.s3.PutObject", verificar_pdf)
                with Stubber(s3) as stub, patch("boto3.client", return_value=s3) as crear_cliente:
                    stub.add_response("list_objects_v2", {}, {
                        "Bucket": "bucket-ficticio", "Prefix": "operaciones/bcp/", "Delimiter": "/",
                    })
                    for nombre, error, status in (
                        ("000123.pdf", None, 200),
                        ("000124.pdf", "PreconditionFailed", 412),
                        ("987654.pdf", "ConditionalRequestConflict", 409),
                    ):
                        parametros = {
                            "Bucket": "bucket-ficticio",
                            "Key": f"operaciones/bcp/{nombre}",
                            "Body": ANY,
                            "ContentType": "application/pdf",
                            "IfNoneMatch": "*",
                        }
                        if error:
                            stub.add_client_error(
                                "put_object", service_error_code=error,
                                http_status_code=status, expected_params=parametros,
                            )
                        else:
                            stub.add_response("put_object", {}, parametros)

                    tareas = {numero: {"BCP-POG"} for numero in ("123", "124", "987654")}
                    with patch("sync_certificados_sisman_ascensores.consultar_tareas_sisman", return_value=tareas):
                        codigo, salida, errores = self.ejecutar(self.fixtures, "--region", "us-west-2")
                    stub.assert_no_pending_responses()
                    crear_cliente.assert_called_once_with("s3", region_name="us-west-2")

        self.assertEqual(codigo, 1)
        self.assertIn("Subido '000123.pdf'", salida)
        self.assertIn("Omitido '000124.pdf' -> 'operaciones/bcp/000124.pdf': la clave ya existe", salida)
        self.assertIn("Fallido '987654.pdf'", errores)
        self.assertIn("ConditionalRequestConflict", errores)
        self.assertIn("subidos=1, omitidos=1, fallidos=1", salida)
        for nombre, contenido in originales.items():
            self.assertEqual((self.fixtures / nombre).read_bytes(), contenido)

    def test_sube_solo_nuevos_y_omite_todos_al_repetir(self):
        argumentos = ("--bucket", "bucket-ficticio", "--region", "us-east-1", "--prefix=")
        tareas = {numero: {"BCP-POG"} for numero in ("123", "124", "987654")}
        with patch.dict(os.environ, {}, clear=True), patch(
            "sync_certificados_sisman_ascensores.consultar_tareas_sisman", return_value=tareas
        ), patch("boto3.client") as cliente:
            s3 = cliente.return_value
            s3.get_paginator.return_value.paginate.side_effect = [
                [{"Contents": [{"Key": "000123.pdf"}]}, {"Contents": [{"Key": "987654.pdf"}]}],
                [{"Contents": [{"Key": nombre} for nombre in ("000123.pdf", "000124.pdf", "987654.pdf")]}],
            ]
            codigo, salida, errores = self.ejecutar(self.fixtures, *argumentos)
            self.assertEqual((codigo, errores), (0, ""))
            self.assertIn("subidos=1, omitidos=2, fallidos=0", salida)

            codigo, salida, errores = self.ejecutar(self.fixtures, *argumentos)
            self.assertEqual((codigo, errores), (0, ""))
            self.assertIn("subidos=0, omitidos=3, fallidos=0", salida)
            s3.put_object.assert_called_once_with(
                Bucket="bucket-ficticio", Key="000124.pdf", Body=ANY,
                ContentType="application/pdf", IfNoneMatch="*",
            )

    def test_prefijo_vacio_simula_y_sube_un_pdf_en_la_raiz(self):
        with TemporaryDirectory() as carpeta, patch.dict(os.environ, {"BCP_S3_PREFIX": "otro/"}, clear=True):
            pdf = Path(carpeta) / "000123.PDF"
            pdf.write_bytes((self.fixtures / "000123.pdf").read_bytes())
            with patch("sync_certificados_sisman_ascensores.consultar_tareas_sisman", return_value={"123": {"BCP-POG"}}), patch("boto3.client") as cliente:
                codigo, salida, errores = self.ejecutar(carpeta, "--prefix=", "--dry-run")
                self.assertEqual(codigo, 0)
                self.assertEqual(errores, "")
                self.assertIn("'000123.PDF' -> '000123.pdf'", salida)
                self.assertIn("simulados=1", salida)
                cliente.assert_not_called()

                codigo, salida, errores = self.ejecutar(
                    carpeta, "--prefix=", "--bucket", "bucket-ficticio", "--region", "us-east-1"
                )
                self.assertEqual(codigo, 0)
                self.assertEqual(errores, "")
                self.assertIn("subidos=1", salida)
                put_object = cliente.return_value.put_object
                put_object.assert_called_once_with(
                    Bucket="bucket-ficticio", Key="000123.pdf", Body=ANY,
                    ContentType="application/pdf", IfNoneMatch="*",
                )

    def test_lee_origen_del_entorno_y_contratos_y_destino_del_env_file(self):
        with TemporaryDirectory() as carpeta:
            raiz = Path(carpeta)
            env_file = raiz / "job.env"
            env_file.write_text(
                f"{PREFIJO_ENV}SOURCE_DIR={raiz / 'carpeta-incorrecta'}\n"
                f"{PREFIJO_ENV}CONTRATOS= bcp-pog, cliente-02, BCP-POG\n"
                f"{PREFIJO_ENV}ANIO=2026\n"
                f"{PREFIJO_ENV}S3_BUCKET=bucket-ficticio\n"
                f"{PREFIJO_ENV}S3_REGION=us-east-1\n"
                f"{PREFIJO_ENV}S3_PREFIX=\n",
                encoding="utf-8",
            )
            entorno = {f"{PREFIJO_ENV}SOURCE_DIR": str(self.fixtures)}
            tareas = {"123": {"BCP-POG"}, "124": {"CLIENTE-02"}}
            with patch.dict(os.environ, entorno, clear=True), patch(
                "sync_certificados_sisman_ascensores.consultar_tareas_sisman", return_value=tareas
            ) as consultar, patch("boto3.client") as cliente, redirect_stdout(io.StringIO()):
                self.assertEqual(main(["--env-file", str(env_file)]), 0)
                self.assertEqual(consultar.call_args.args[1:], (2026, ("BCP-POG", "CLIENTE-02")))
                cliente.assert_called_once_with("s3", region_name="us-east-1")
                subidas = cliente.return_value.put_object.call_args_list
                self.assertEqual([c.kwargs["Key"] for c in subidas], ["000123.pdf", "000124.pdf"])
                self.assertEqual({c.kwargs["Bucket"] for c in subidas}, {"bucket-ficticio"})

    def test_tarea_compartida_por_dos_contratos_no_se_sube(self):
        with TemporaryDirectory() as carpeta, patch.dict(os.environ, {}, clear=True):
            (Path(carpeta) / "000123.pdf").touch()
            tareas = {"123": {"BCP-POG", "CLIENTE-02"}}
            with patch("sync_certificados_sisman_ascensores.consultar_tareas_sisman", return_value=tareas), patch(
                "boto3.client"
            ) as cliente:
                codigo, salida, errores = self.ejecutar(
                    carpeta, "--contratos", "BCP-POG,CLIENTE-02",
                    "--bucket", "bucket-ficticio", "--region", "us-east-1", "--prefix=",
                )
        cliente.assert_not_called()
        self.assertEqual(codigo, 1)
        self.assertIn("fallidos=1", salida)
        self.assertIn("tarea compartida por BCP-POG, CLIENTE-02", errores)
