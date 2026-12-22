import type {
  Cliente,
  MantenimientoCorrectivo,
  Maquina,
  Llamada,
  MantenimientoPreventivo,
  UsuarioPortal,
} from '../types/modelosDominio';
import { codigosReclamoFinal } from '../types/modelosDominio';

// Cliente y sedes BCP como contexto de demostración. Equipos y servicios ficticios y deterministas.
export const clientes: Cliente[] = [
  {
    id: 'cli-01',
    nombre: 'Banco de Crédito del Perú',
    ruc: '20100047218',
    locaciones: [
      'BCP Sede Central · La Molina',
      'BCP Rivera Navarrete · San Isidro',
      'BCP Ricardo Palma · Miraflores',
      'BCP San Borja Sur · San Borja',
      'BCP Chacarilla · Santiago de Surco',
      'BCP San Felipe · Jesús María',
    ],
    activo: true,
  },
];
const brands = ['Otis', 'Schindler', 'KONE', 'Mitsubishi'];
const equipmentCodes = [
  '67NE3485',
  '67NE3484',
  '67NE3481',
  '67NE3479',
  '67NE3476',
  '67NE3474',
  '67NE3471',
  '67NE3469',
  '67NE3467',
  '67NE3463',
  '67NE3460',
  '67NE3458',
];
// Las seis sedes de la demostración pertenecen al BCP; los equipos y servicios son ficticios.
// Las fechas son ficticias y permiten comparar distintas antigüedades por sede.
const inoperativeDates: Record<number, string> = {
  0: '2026-10-05',
  2: '2026-10-12',
  4: '2026-10-07',
  6: '2026-10-14',
  8: '2026-10-11',
  10: '2026-10-17',
};
export const maquinas: Maquina[] = Array.from({ length: 12 }, (_, index) => {
  const client = clientes[0]!;
  return {
    id: `ASC-${String(index + 1).padStart(3, '0')}`,
    codigo: equipmentCodes[index]!,
    nombre: `Ascensor ${String((index % 2) + 1).padStart(2, '0')}`,
    marca: brands[index % brands.length]!,
    modelo: ['Gen2', '3300', 'MonoSpace', 'Nexiez'][index % 4]!,
    locacion: client.locaciones[Math.floor(index / 2)]!,
    idCliente: client.id,
    estado: inoperativeDates[index] ? 'Parado' : index === 7 ? 'Provisional' : 'Operativo',
    fechaInicioInoperatividad: inoperativeDates[index],
    ultimoMantenimiento: `2026-10-${String(2 + index).padStart(2, '0')}`,
  };
});
// Dos equipos adicionales por sede, conservando los códigos e IDs existentes.
maquinas.push(
  ...Array.from({ length: 12 }, (_, index): Maquina => {
    const client = clientes[0]!;
    const status: Maquina['estado'] =
      index % 2 === 0 ? 'Provisional' : index % 4 === 1 ? 'Operativo' : 'Parado';
    return {
      id: `ASC-${String(index + 13).padStart(3, '0')}`,
      codigo: `67NE${3457 - index}`,
      nombre: `Ascensor ${String((index % 2) + 3).padStart(2, '0')}`,
      marca: brands[index % brands.length]!,
      modelo: ['Gen2', '3300', 'MonoSpace', 'Nexiez'][index % 4]!,
      locacion: client.locaciones[Math.floor(index / 2)]!,
      idCliente: client.id,
      estado: status,
      ...(status === 'Parado' ? { fechaInicioInoperatividad: '2026-10-15' } : {}),
      ultimoMantenimiento: `2026-10-${String(4 + index).padStart(2, '0')}`,
    };
  }),
);
export const usuariosPortal: UsuarioPortal[] = [
  {
    id: 'usr-01',
    nombre: 'Mariana Torres',
    nombreUsuario: 'admin@demo.local',
    rol: 'Administrador',
    idCliente: '',
    locaciones: [],
    activo: true,
  },
  ...clientes.map((client, index): UsuarioPortal => ({
    id: `usr-0${index + 2}`,
    nombre: ['Ana Salazar', 'Diego Rojas', 'Lucía Paredes'][index]!,
    nombreUsuario: `cliente${index + 1}@demo.local`,
    rol: 'Cliente',
    idCliente: client.id,
    locaciones: [...client.locaciones],
    activo: true,
  })),
];
const emergencyKinds = [
  {
    tipo: 'Atrapamiento',
    reclamo: 'Hay personas atrapadas en el ascensor detenido entre pisos.',
    grupo: 'Cabina',
    subgrupo: 'Nivelación',
    elementoUtilizado: 'Sistema de cabina',
    observacion: 'Detención entre pisos; se realiza liberación segura y revisión de nivelación.',
  },
  {
    tipo: 'Puerta no cierra',
    reclamo: 'La puerta del ascensor no cierra y el equipo no inicia el viaje.',
    grupo: 'Accesos',
    subgrupo: 'Puerta',
    elementoUtilizado: 'Sensor de puerta',
    observacion: 'Se revisa la detección de obstáculos y el cierre de puertas.',
  },
  {
    tipo: 'Ruido excesivo',
    reclamo: 'El ascensor presenta ruidos fuertes durante el recorrido.',
    grupo: 'Mecánica',
    subgrupo: 'Motor',
    elementoUtilizado: 'Contactores',
    observacion: 'Se inspecciona ruido durante el recorrido y el conjunto de accionamiento.',
  },
  {
    tipo: 'Otros',
    reclamo: 'El ascensor se detiene de manera intermitente y requiere revisión.',
    grupo: 'Otros',
    subgrupo: 'Sensor',
    elementoUtilizado: 'Sin registro',
    observacion: 'Incidencia reportada para diagnóstico del sensor y verificación funcional.',
  },
];
export const llamadas: Llamada[] = [];
// Corte ficticio: 15/10/2026 en Lima. Cada localidad tiene siete llamadas el 07/10/2026.
for (const year of [2025, 2026]) {
  for (let month = 1; month <= (year === 2026 ? 10 : 12); month += 1) {
    const days =
      year === 2026 && month === 10 ? Array.from({ length: 15 }, (_, i) => i + 1) : [4, 12, 21];
    for (let site = 0; site < 6; site += 1) {
      const siteEquipment = maquinas.filter(
        (item) => item.locacion === clientes[0]!.locaciones[site],
      );
      for (const day of days) {
        const count =
          year === 2026 && month === 10
            ? day === 7
              ? 7
              : 1 + ((day + site) % 4)
            : 2 + ((month * 3 + site + (year - 2025) * 2 + day) % 7);
        for (let call = 0; call < count; call += 1) {
          const seed = year + month + day + site + call;
          const item = siteEquipment[call % siteEquipment.length]!;
          const kind = emergencyKinds[seed % emergencyKinds.length]!;
          const status: Llamada['estado'] =
            year === 2026 && month === 10 && seed % 8 === 0
              ? 'Pendiente'
              : year === 2026 && month === 10 && seed % 8 === 1
                ? 'En atención'
                : 'Resuelta';
          llamadas.push({
            id: String(730004 + llamadas.length),
            idMaquina: item.id,
            codigoMaquina: item.codigo,
            ubicacionMaquina: item.nombre,
            idCliente: item.idCliente,
            locacion: item.locacion,
            fecha: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(8 + call).padStart(2, '0')}:${String((site * 7 + call * 3) % 60).padStart(2, '0')}:00-05:00`,
            ...kind,
            estado: status,
            estadoOperativo: item.estado,
            // Datos ficticios para demostrar las columnas de atención; sin equivalencias de códigos.
            mecanicoEmergencia:
              status === 'Pendiente'
                ? undefined
                : ['Carlos Vega', 'Rosa Medina', 'Luis Campos'][(seed + call) % 3],
            tipoReclamoFinal:
              status === 'Resuelta'
                ? codigosReclamoFinal[seed % codigosReclamoFinal.length]
                : undefined,
            observacion: `${kind.observacion} ${status === 'Resuelta' ? 'Atención finalizada.' : status === 'En atención' ? 'Técnico en proceso de atención.' : 'Pendiente de asignación técnica.'}`,
            minutos: status === 'Pendiente' ? 0 : 18 + ((seed * 7) % 83),
          });
        }
      }
    }
  }
}
export const mantenimientosPreventivos: MantenimientoPreventivo[] = Array.from(
  { length: 15 },
  (_, index) => {
    const item = maquinas[index % 12]!;
    const day = `2026-${index === 14 ? '09' : '10'}-${String(index < 10 ? index + 2 : index + 8).padStart(2, '0')}`;
    const date = `${day}T08:${String(10 + index).padStart(2, '0')}:${String((index * 7) % 60).padStart(2, '0')}-05:00`;
    const completedAt =
      index < 10
        ? `${day}T10:${String(15 + index).padStart(2, '0')}:${String((index * 11 + 5) % 60).padStart(2, '0')}-05:00`
        : undefined;
    return {
      id: String(544248 - index),
      idMaquina: item.id,
      idCliente: item.idCliente,
      locacion: item.locacion,
      fecha: date,
      fechaFin: completedAt,
      servicio: 'Ascensores',
      codigoMaquina: item.codigo,
      ubicacionMaquina: item.nombre,
      supervisor: 'Luis Salas',
      estado: index < 10 ? 'Completado' : index < 12 ? 'En curso' : 'Pendiente',
      ...(index >= 12
        ? {
            motivoPendiente:
              index === 13 ? ('Pendiente de aprobación' as const) : ('Pendiente de firma' as const),
          }
        : {}),
      tecnico: ['Carlos Vega', 'Rosa Medina', 'Luis Campos'][index % 3]!,
    };
  },
);
mantenimientosPreventivos.push(
  ...maquinas.slice(12).map((item, index): MantenimientoPreventivo => ({
    id: String(544233 - index),
    idMaquina: item.id,
    codigoMaquina: item.codigo,
    ubicacionMaquina: item.nombre,
    idCliente: item.idCliente,
    locacion: item.locacion,
    fecha: `${item.ultimoMantenimiento}T08:00:00-05:00`,
    fechaFin: `${item.ultimoMantenimiento}T10:00:00-05:00`,
    estado: 'Completado',
    servicio: 'Ascensores',
    tecnico: ['Carlos Vega', 'Rosa Medina', 'Luis Campos'][index % 3]!,
    supervisor: 'Luis Salas',
  })),
);
// Historial ficticio de marzo a agosto para visualizar la evolución mensual.
for (let month = 3; month <= 8; month++) {
  maquinas.forEach((item, index) => {
    const day = `2026-${String(month).padStart(2, '0')}-${String(2 + index % 24).padStart(2, '0')}`;
    const completed = (index + month) % 5 !== 0;
    mantenimientosPreventivos.push({
      id: String(530000 + month * 100 + index), idMaquina: item.id, idCliente: item.idCliente,
      locacion: item.locacion, codigoMaquina: item.codigo, ubicacionMaquina: item.nombre,
      fecha: `${day}T08:00:00-05:00`, fechaFin: completed ? `${day}T10:00:00-05:00` : undefined,
      estado: completed ? 'Completado' : 'Pendiente', motivoPendiente: completed ? undefined : 'Pendiente de firma', servicio: 'Ascensores',
      tecnico: ['Carlos Vega', 'Rosa Medina', 'Luis Campos'][index % 3]!, supervisor: 'Luis Salas',
    });
  });
}
const correctiveDescriptions = [
  'Ajuste de puertas de cabina',
  'Reemplazo de sensor de nivelación',
  'Reparación del sistema de cierre',
  'Cambio de contactor de maniobra',
  'Corrección de ruido en guía',
  'Reparación de botonera de llamada',
];
const correctiveStatuses: MantenimientoCorrectivo['estado'][] = [
  'Completado',
  'En curso',
  'Pendiente',
  'Completado',
  'Completado',
  'Pendiente',
  'En curso',
  'Completado',
  'Pendiente',
  'Completado',
];
export const mantenimientosCorrectivos: MantenimientoCorrectivo[] = Array.from(
  { length: 30 },
  (_, index) => {
    const item = maquinas[index % maquinas.length]!;
    const status = correctiveStatuses[index % correctiveStatuses.length]!;
    const year = index < 15 ? 2025 : 2026;
    const month = (index % (year === 2025 ? 12 : 10)) + 1;
    const day = ((index * 7) % 27) + 1;
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(8 + (index % 9)).padStart(2, '0')}:${String((index * 11) % 60).padStart(2, '0')}:00-05:00`;
    return {
      id: String(730030 - index),
      idMaquina: item.id,
      idCliente: item.idCliente,
      locacion: item.locacion,
      distrito: item.locacion.split('·').at(-1)?.trim() ?? 'Sin distrito',
      fecha: date,
      fechaFin:
        status === 'Completado'
          ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(10 + (index % 7)).padStart(2, '0')}:${String((index * 13) % 60).padStart(2, '0')}:30-05:00`
          : undefined,
      descripcion: correctiveDescriptions[index % correctiveDescriptions.length]!,
      estado: status,
      monto: 850 + ((index * 375) % 6400),
      ...(status === 'Completado' ? { duracionMinutos: 45 + ((index * 29) % 195) } : {}),
      tecnico: ['Carlos Vega', 'Rosa Medina', 'Luis Campos'][index % 3]!,
      supervisor: 'Luis Salas',
    };
  },
);

// Llamadas ficticias para cada sede durante la primera semana de noviembre.
for (let day = 1; day <= 7; day++) {
  for (let site = 0; site < clientes[0]!.locaciones.length; site++) {
    const ejemplos = llamadas.filter((registro) => registro.locacion === clientes[0]!.locaciones[site]).slice(0, 3);
    for (const registro of ejemplos) {
      // Dos llamadas sin atender por sede para probar pendientes en noviembre.
      const pendiente = day <= 2 && registro === ejemplos[0];
      llamadas.push({
        ...registro,
        id: String(790000 + (day - 1) * 18 + site * 3 + ejemplos.indexOf(registro)),
        fecha: `2026-11-${String(day).padStart(2, '0')}${registro.fecha.slice(10)}`,
        ...(pendiente ? {
          estado: 'Pendiente' as const,
          minutos: 0,
          mecanicoEmergencia: undefined,
          tipoReclamoFinal: undefined,
          elementoUtilizado: 'Sin registro',
          observacion: 'Llamada registrada. Pendiente de asignación y atención técnica.',
        } : {}),
      });
    }
  }
}

// Actividad ficticia de noviembre para la demostración.
for (const [registros, prefijo] of [
  [mantenimientosPreventivos, 790100],
  [mantenimientosCorrectivos, 790200],
] as const) {
  const ejemplos = registros.slice(0, 6);
  for (const [index, registro] of ejemplos.entries()) {
    const fecha = `2026-11-01${registro.fecha.slice(10)}`;
    registros.push({
      ...registro,
      id: String(prefijo + index),
      fecha,
      ...('fechaFin' in registro && registro.fechaFin
        ? { fechaFin: `2026-11-01${registro.fechaFin.slice(10)}` }
        : {}),
    } as never);
  }
}
