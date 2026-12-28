# InsectTrack: equivalencia funcional web

La versión nativa es la referencia funcional y visual. El objetivo es equivalencia completa en navegadores móviles, no una versión reducida. Rama de trabajo: `feature/expo-web`.

Actualización del 21/12/2026: véase [diagnóstico de permisos, diálogos y EXIF](web-issues-2026-12-21.md).

## Cambios de esta fase

- Mapa: prioridad para una selección confirmada previa; si no existe, centrado GPS silencioso únicamente con permiso ya concedido. No solicita permiso automáticamente. Si no puede consultar el permiso, mantiene la vista inicial y ofrece el botón explícito.
- Botón para solicitar ubicación y centrar; punto GPS azul independiente del marcador verde del avistamiento. Una respuesta tardía automática no desplaza una vista explorada. No se muestran coordenadas numéricas.
- GPS web: usa la Geolocation API, sin exigir Permissions API para solicitudes explícitas. Timeout de 20 segundos; posición nueva para captura. Reutiliza exactamente el validador nativo: precisión máxima de 100 m, antigüedad máxima de 15 minutos, coordenadas finitas y dentro de rango.
- Cámara web: conserva GPS antes de captura. Después presenta «Abrir cámara», reutilizando estilos de avisos de la aplicación. Esta pulsación llama a ImagePicker sin ningún await previo. Cancelar permite salir incluso si un navegador no comunica la cancelación del selector. El mismo servicio se utiliza en captura inicial, reintento y repetición desde revisión.
- Galería y cámara: lectura local del archivo original que entrega ImagePicker con exifr 7.1.3. Solo DateTimeOriginal y OffsetTimeOriginal. La fecha es candidata y sigue requiriendo la confirmación existente del usuario en el flujo de galería.
- No se utilizan fecha de modificación, selección o subida, ni GPS EXIF para atribuir el lugar. Metadatos ausentes, corruptos o fechas inválidas producen `unknown`; se mantiene la entrada manual existente.
- `captureReturnedAt` sigue siendo el momento de retorno del selector, usado por el flujo de cámara. No se etiqueta como DateTimeOriginal ni se convierte en fecha EXIF.

## Inventario funcional

«Compartida» indica reutilización de la implementación, no una certificación de funcionamiento visual. No ha sido posible automatizar un navegador en este entorno.

| Funcionalidad | Estado web y evidencia | Pendiente o límite |
| --- | --- | --- |
| Inicio y selección de origen | Pantallas y navegación compartidas; exportación correcta | Comprobación táctil y lectores de pantalla |
| Cámara inicial, reintento y repetición | Adaptada con activación explícita; tests de llamada inmediata, cancelación y exclusión de solicitudes simultáneas | Probar cámara real, retorno/cancelación y permisos en Safari iOS y Chrome Android |
| Galería y cambio de fotografía | ImagePicker compartido con adaptador de EXIF; prueba de lectura del archivo original | El navegador puede ofrecer una copia convertida o sin EXIF; HEIC sigue sujeto al soporte y a los formatos admitidos por el envío |
| Revisión y aceptación de fotografías | Código y criterios compartidos, conservación del borrador anterior al fallar repetición | Avisos de repetición y descarte adaptados mediante AppAlert; probar interacción en móvil |
| Fecha EXIF | Parser real verificado con JPEG binario de prueba; misma validación nativa; sin conversión horaria | No se ha inspeccionado el original de la fotografía del usuario, porque no se facilitó el archivo ni su ruta |
| Ubicación de fotografías de cámara | GPS previo, nunca GPS EXIF; validador compartido y probado | HTTPS/localhost, permisos del sitio y precisión disponible; no se rebaja el umbral para que pase |
| Ubicación manual de galería | Selección, modificación, confirmación y cancelación implementadas; guarda `source: manual` | Prueba interactiva de centrado GPS, zoom, cambios de orientación y respuestas tardías |
| Formularios y fecha/hora manual | Selectores web ya existentes; se mantienen callbacks y validadores comunes | Revisar selectores del sistema en cada navegador, teclado y cierre del editor |
| Confirmaciones y avisos | AppNotice reutilizable; captura usa un modal con acción inmediata | Los usos de Alert.alert en revisión se sustituyen por AppAlert: nativo conserva Alert, web usa modal con los mismos mensajes y callbacks |
| Ayudas y pantallas informativas | Contenido, estilos y rutas compartidos; exportación correcta | Comprobar modales, enlaces externos, scroll y accesibilidad |
| Navegación interna | Expo Router compartido; nuevas diferencias aisladas por plataforma | Back del navegador, navegación durante envío y recuperación tras recarga necesitan pruebas. El borrador está en memoria, también en la arquitectura existente |
| Recuperación de permisos | Solicitud explícita GPS adaptada, error de recentrado con instrucciones del navegador | LocationScreen/CameraScreen usan mensajes de permisos del sitio y reintento en web; los ajustes nativos se conservan solo en Android/iOS |
| Preparación y envío | Validador, metadatos, FormData, idempotencia, timeout y resultados compartidos; usa photo.file en web | No se ha enviado nada al servidor. Verificar HTTPS, CORS y preflight de Idempotency-Key con backend de pruebas |
| Resultado de envío | Pantalla compartida, conservación del borrador al fallar | Probar respuesta aceptada, rechazo, conflicto, error y timeout sin duplicar registros |

## Limitaciones verificadas del navegador

- Geolocalización requiere contexto seguro: HTTPS o localhost. Abrir la IP LAN del equipo por HTTP desde el móvil no equivale a localhost.
- Un input de captura no es acceso directo al sensor con getUserMedia. El navegador/SO decide si abre cámara, selector o una elección; en escritorio puede ofrecer archivos. No es obligatorio que aparezca un permiso de cámara gestionado por la página.
- No se puede garantizar que el archivo entregado por el selector conserve los EXIF del original. No se inventan los datos que falten.
- Sin soporte para consultar permisos, se omite únicamente el centrado automático; el botón explícito sigue solicitando ubicación.
- El mapa depende de la conexión y de la disponibilidad de las teselas de OpenStreetMap, con atribución visible.
- La librería EXIF completa incluye carga opcional de módulos Node para otros usos; Metro puede avisar sobre un require dinámico. Se carga solo al leer el archivo en web. No se incluye en el host nativo.
- Metro puede avisar sobre imágenes del CSS original de Leaflet que no se usan con el marcador propio.

## Comprobaciones y pruebas manuales

Comandos de validación:

```sh
npx tsc --noEmit
npx expo lint
node --test tests/*.test.cjs
npx expo export --platform web --output-dir /tmp/insecttrack-web-parity
npx expo export --platform android --platform ios --output-dir /tmp/insecttrack-native-parity-fixed
```

Los tests de servicios ejercitan EXIF binarios con el parser real, fechas inválidas, ausencia de DateTimeOriginal, offset desconocido, ausencia de Permissions API, permiso concedido/denegado, contexto inseguro, precisión y antigüedad GPS, activación de cámara y cancelación. No sustituyen pruebas visuales ni de hardware.

En Safari iOS y Chrome Android, con HTTPS:

1. Galería → revisión → mapa: con permiso sin conceder, no aparece solicitud automática. Elegir punto y confirmar sigue siendo posible.
2. Con permiso ya concedido y sin selección anterior, comprobar centrado inicial. Explorar mientras llega GPS: la respuesta tardía no debe desplazar la vista.
3. Con ubicación guardada, volver al mapa: debe centrar esa selección. Pulsar GPS: centrar sin cambiar el marcador verde ni guardar automáticamente. No mostrar números.
4. Denegar GPS desde el botón: conservar mapa, selección y posibilidad de confirmar. Volver sin confirmar y comprobar que el borrador conserva la ubicación anterior.
5. Hacer fotografía → GPS → Abrir cámara → capturar → revisión. Repetir y cancelar; comprobar que no queda la interfaz bloqueada y se conserva la fotografía anterior al cancelar repetición.
6. Probar GPS impreciso/no disponible: no debe guardarse una foto con ubicación inválida. El umbral sigue siendo 100 m y 15 minutos.
7. Seleccionar una foto original con DateTimeOriginal conocido; comprobar fecha, segundos y offset. Confirmar que no usa la fecha de hoy por defecto. Comparar con una copia sin EXIF y con la zona horaria del dispositivo cambiada.
8. Completar fecha manual, fecha sin hora y «No recuerdo la fecha»; comprobar que se mantiene la validación del formulario.
9. Confirmar cancelación del selector de archivos/cámara en cada navegador. Si el navegador no notifica cancel, el botón Cancelar del modal de captura debe permitir salir.
10. Probar navegación atrás, recarga y cambio de orientación. Ejecutar una prueba de regresión nativa en Android/iOS.
11. Probar los diálogos adaptados de descarte y errores. Probar envíos exclusivamente contra backend de pruebas, incluyendo CORS, idempotencia y timeout.

## Archivos de esta fase

Nuevos:

- src/app/_layout.web.tsx
- src/components/CameraCaptureHost.tsx
- src/components/CameraCaptureHost.web.tsx
- src/services/camera.web.ts
- src/services/gallery.web.ts
- src/services/location.web.ts
- src/services/photoLocationValidation.ts
- src/services/readPhotoCaptureTime.web.ts
- tests/webAdapters.test.cjs
- docs/expo-web-equivalence.md

Modificados (incluye archivos web sin registrar de la fase anterior):

- src/components/SightingLocationMap.web.tsx
- src/components/SightingLocationMap.web.css
- src/screens/SightingLocationScreen.web.tsx
- src/services/location.ts: extracción literal del validador, sin alterar el comportamiento nativo
- tests/sightingValidation.test.cjs: apunta al mismo validador extraído
- package.json y package-lock.json: exifr 7.1.3; sin actualización de dependencias existentes

## Referencias

- [Expo SDK 58 ImagePicker](https://docs.expo.dev/versions/v58.0.0/sdk/imagepicker/)
- [Expo SDK 58 Location](https://docs.expo.dev/versions/v58.0.0/sdk/location/)
- [MDN Geolocation](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition)
- [MDN activación para showPicker](https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/showPicker)
- [exifr: opciones pick y reviveValues](https://github.com/MikeKovarik/exifr)
