# Sincronizar certificados de SISMAN con S3

`sync_certificados_sisman_ascensores_desa.exe` es una aplicación de consola para ejecución manual
o programada en Windows. Consulta los procedimientos `ASC_SMAN_P_GET_LLAMADA`,
`ASC_SMAN_P_GET_CORRECTIVO` y `ASC_SMAN_P_GET_PREVENTIVO` para cada contrato
configurado (`BCP-POG` por defecto) y el año inicial indicado (2025 por defecto). Cruza los valores numéricos de
`nro_tarea_of` con los nombres de archivo del primer nivel de la carpeta
`C:\ruta\de\ejemplo`.
Configura la carpeta con `SYNC_CERTIFICADOS_SISMAN_ASCENSORES_SOURCE_DIR` o cámbiala para una corrida con `--source-dir`. Acepta extensiones
`.pdf` y `.PDF` y nombres que tengan únicamente dígitos del `0` al `9` antes de
la extensión. Por ejemplo, `000123.PDF` genera la clave `prefijo/000123.pdf`.
Informa los archivos ignorados y conserva todos los originales. Al comparar
tareas tolera el relleno con ceros y, al generar la clave S3, conserva los
ceros del nombre del archivo. Puedes exportar las tareas validadas con
`--tasks-file` a un archivo de texto nuevo. Si varios contratos configurados devuelven el mismo número de tarea y existe un PDF correspondiente, la corrida informa un fallo para ese PDF y sigue con los demás.

### Compilar y probar en Windows

En PowerShell con Python 3.12, ejecuta desde la raíz de este proyecto:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r .\requirements-certificados-bcp.txt
.\.venv\Scripts\python.exe -m PyInstaller --noconfirm --clean --onefile --console --specpath .\build --workpath .\build --distpath .\dist --name sync_certificados_sisman_ascensores_desa .\sync_certificados_sisman_ascensores.py
.\.venv\Scripts\python.exe -m unittest discover -s .\tests -v
```

El ejecutable queda en `dist\sync_certificados_sisman_ascensores_desa.exe`. Para probarlo sin red
ni credenciales de AWS, crea un archivo temporal con un nombre válido:

```powershell
$prueba = Join-Path ([System.IO.Path]::GetTempPath()) ('certificados-desa-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $prueba | Out-Null
$pdf = Join-Path $prueba '000123.pdf'
try {
    New-Item -ItemType File -Path $pdf | Out-Null
    & '.\dist\sync_certificados_sisman_ascensores_desa.exe' `
        --source-dir $prueba --dry-run --offline --prefix 'pruebas-bcp/'
} finally {
    Remove-Item -LiteralPath $pdf, $prueba
}
```

La simulación lista `pruebas-bcp/000123.pdf`. El resumen esperado es
`subidos=0, omitidos=0, fallidos=0, simulados=1`. Si no configuras un prefijo, `--dry-run` usa
`pruebas-bcp/` de forma predeterminada.

### Validar con SISMAN sin subir archivos

Completa la conexión SQL en tu archivo `.env`. Instala el driver que declares en `SYNC_CERTIFICADOS_SISMAN_ASCENSORES_SQL_ODBC_DRIVER`. El ejecutable busca `.env` junto a él por defecto. Usa `--env-file` si está en otra carpeta. Las credenciales se leen al ejecutar y quedan fuera del `.exe`.

```powershell
& 'C:\ruta\de\ejemplo\sync_certificados_sisman_ascensores_desa.exe' `
    --env-file 'C:\ruta\de\ejemplo\.env' `
    --dry-run
```

`--dry-run` consulta SISMAN y muestra las coincidencias sin contactar a S3.
`--dry-run --offline` sirve para probar los nombres de los archivos ficticios.
Las subidas siempre requieren validar las tareas en SISMAN.

### Preparar la subida real

Define estos valores en `.env` o en el entorno de la cuenta que ejecuta el job. La prioridad es argumento, variable del entorno, archivo `.env` y valor predeterminado. Las configuraciones existentes con `BCP_S3_*` y `SISMAN_*` siguen funcionando como alias. En un mismo origen de configuración prevalece el nombre nuevo.

| Argumento | Variable de entorno |
| --- | --- |
| `--source-dir` | `SYNC_CERTIFICADOS_SISMAN_ASCENSORES_SOURCE_DIR` |
| `--contratos` | `SYNC_CERTIFICADOS_SISMAN_ASCENSORES_CONTRATOS` |
| `--anio` | `SYNC_CERTIFICADOS_SISMAN_ASCENSORES_ANIO` |
| `--bucket` | `SYNC_CERTIFICADOS_SISMAN_ASCENSORES_S3_BUCKET` |
| `--region` | `SYNC_CERTIFICADOS_SISMAN_ASCENSORES_S3_REGION` |
| `--prefix` | `SYNC_CERTIFICADOS_SISMAN_ASCENSORES_S3_PREFIX` |

Usa rutas absolutas para el ejecutable y el origen. La siguiente invocación
usa una ruta UNC y valores de ejemplo que debes sustituir por los del proveedor:

```powershell
& 'C:\ruta\de\ejemplo\sync_certificados_sisman_ascensores_desa.exe' `
    --env-file 'C:\ruta\de\ejemplo\.env' `
    --source-dir '\\servidor\SISMAN\Certificados BCP' `
    --bucket 'bucket-del-proveedor' --region 'region-del-proveedor' --prefix 'certificados-bcp/'
```

La cuenta de Windows que ejecuta el job debe poder leer la carpeta compartida y
tener acceso a las credenciales mediante la cadena estándar de boto3. Por
ejemplo, si el proveedor configura un perfil de AWS para esa cuenta, selecciona
el perfil con `AWS_PROFILE` en el entorno del job.

El script lista el destino antes de subir y omite las claves ya presentes sin abrir el PDF local.
Envía los nuevos con `Content-Type: application/pdf` e `If-None-Match: *`.
Si otra ejecución creó la misma clave después del listado, S3 devuelve 412 y el script la registra como omitida.
Los archivos ignorados también cuentan como omitidos. El rol necesita `s3:ListBucket` para el listado.
Otros errores de subida se registran como fallos y el script continúa con los
archivos restantes. El código de salida es `0` si no hubo errores, `1` ante un
error de lectura, inicialización del cliente, listado o subida, y `2` si faltan
argumentos o configuración obligatoria.
