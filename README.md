# Tempo

Agenda semanal personal en español. Incluye actividades por hora, rutinas recurrentes y calendarios ICS.

## Iniciar

Con Node.js 18 o posterior, abre una terminal en esta carpeta y ejecuta:

```powershell
npm start
```

Abre [http://localhost:3000](http://localhost:3000). Puedes elegir otro puerto mediante la variable de entorno `PORT`.

La dirección pública configurada es `https://calen.xrepot.com`. Se utiliza al generar enlaces de suscripción. Para cambiarla, define `PUBLIC_ORIGIN` al iniciar el servidor. El dominio debe apuntar a una instalación desplegada de Tempo para que la dirección pública funcione.

## Uso

- **Nueva actividad** permite definir fecha, horario, tipo, prioridad y repetición diaria o semanal. También puedes pulsar una celda vacía del calendario.
- **Rutinas semanales** permite editar o quitar rutinas. Las actividades de ejemplo se pueden eliminar juntas con **Quitar ejemplos**.
- **Suscripciones** admite enlaces HTTP(S) o webcal a calendarios ICS y archivos .ics. Asigna una prioridad a cada calendario y activa o desactiva su visibilidad.
- Los enlaces se actualizan aproximadamente cada 15 minutos mientras la aplicación está abierta. Los archivos importados son una copia estática.
- Los colores indican prioridad alta, media o baja. Pulsa una prioridad en el menú para filtrar la vista.
- **Horas libres** muestra huecos de al menos 30 minutos. Pulsa un hueco para crear una actividad con ese horario.
- Los cruces de horario se resuelven automáticamente. La actividad de mayor prioridad ocupa el intervalo y las demás conservan sus partes libres. En caso de empate se usa la hora de inicio y después el identificador. Las actividades originales siguen disponibles para edición.
- **Mi enlace de agenda** crea una suscripción ICS con la agenda combinada. Añade la URL en la opción de calendario suscrito de tu teléfono. El enlace incluye los próximos 365 días y los 30 anteriores.

## Usar el enlace desde el teléfono

En **Mi enlace de agenda** se muestra el enlace del dominio público configurado. Para usarlo desde el teléfono hace falta publicar Tempo en ese dominio y mantener el servidor disponible.

Los cambios realizados en la web se guardan también en `.tempo-data` al crear el enlace. El servidor actualiza las suscripciones externas cuando se consulta el enlace y han pasado al menos 15 minutos desde su última actualización. El calendario del teléfono decide cuándo volver a consultar. Comparte la URL solo con quien deba ver tu agenda.

Los datos se guardan en el almacenamiento local del navegador. Utiliza el mismo navegador y dirección para recuperar tu agenda. La aplicación no sincroniza cambios con los calendarios externos. La importación admite eventos individuales y reglas de repetición comunes, con limitaciones para reglas avanzadas y excepciones de series.
