# Incidencias web: 21 de diciembre de 2026

Trabajo exclusivo en feature/expo-web. Sin cambios de dependencias, commits, merges ni pushes.

## Diagnóstico

El usuario prueba desde un teléfono Android usando la IP del ordenador en la red local. Si la dirección es http://IP:puerto (el modo habitual del servidor Expo), no es un contexto seguro para el teléfono. La app comprueba `isSecureContext` antes de pedir GPS. En ese caso no puede aparecer un permiso de geolocalización: la API está bloqueada. El flujo nativo exige GPS válido antes de abrir la cámara y web conserva ese criterio; por tanto la cámara tampoco llega a abrirse.

Esto no se ha verificado con acceso al teléfono: se ha confirmado el comportamiento del código bajo contexto inseguro mediante tests. No se debe afirmar que todos los problemas observados tienen esta única causa.

Otros problemas encontrados:

- El mapa ocultaba todos los fallos de la consulta automática. La selección manual seguía disponible, pero faltaban explicación y acción de recuperación.
- Antes de inicializar Leaflet el botón podía llamar a una referencia aún vacía; ahora permanece deshabilitado hasta que esté preparada.
- El timeout nativo de geolocalización puede no incluir la espera del diálogo de permisos. Se añade una espera máxima de la operación y se ignoran respuestas tardías.
- Los tres Alert.alert de PhotoReviewScreen no mostraban diálogos en react-native-web.
- AppNotice difería las acciones a requestAnimationFrame. En web la acción se ejecuta en la misma pulsación para conservar activación del usuario.
- Los mensajes de recuperación mencionaban ajustes de una aplicación instalada. Web usa instrucciones del sitio/navegador y reintento, sin intentar abrir ajustes nativos.
- La cámara web sigue siendo el selector capture de Expo ImagePicker, no getUserMedia. Que no aparezca un permiso de sensor de la página no significa que la solicitud no haya funcionado: Android y el navegador controlan la apertura. No se afirma un permiso de cámara real a partir de la disponibilidad del selector.
- Las pruebas EXIF anteriores usaban sobre todo buffers. Ahora se comprueban también File/Blob y se normalizan sus bytes antes de entregarlos a exifr, evitando depender del FileReader interno y de la lectura parcial. Sin la fotografía concreta no se puede atribuir su fallo a una causa determinada.

## Soluciones

- Resultado GPS web con causa distinguible: HTTP/contexto inseguro, API ausente, permiso sin solicitar/denegado, consulta de permisos no soportada, timeout o posición no disponible.
- AppNotice visible en el mapa ante fallos de ubicación, con Solicitar permiso/Reintentar cuando procede y cierre para continuar manualmente.
- GPS azul solo orientativo; selección verde y coordenadas internas no se sobrescriben. El centrado automático tardío no desplaza una vista explorada. Los números siguen ocultos.
- Diálogos web de información, error y descarte con textos originales, botones Cancelar/Descartar u OK, colores corporativos y confirmación destructiva explícita. Doble pulsación no repite callbacks. Nativo sigue utilizando Alert.
- Reintento de cámara dentro del modal si el selector devuelve error; conserva cancelación y no inventa permisos nativos.
- EXIF: DateTimeOriginal y OffsetTimeOriginal desde los bytes del archivo recibido; no Date.lastModified, selección, subida ni GPS EXIF. Datos ausentes/corruptos siguen como unknown y permiten entrada manual.

## Archivos de esta iteración

Nuevos:

- src/services/appAlert.ts
- src/services/appAlert.web.ts
- src/services/permissionRecovery.ts
- src/services/permissionRecovery.web.ts
- src/components/AppAlertHost.tsx
- src/components/AppAlertHost.web.tsx
- src/components/AppNotice.web.tsx
- docs/web-issues-2026-12-21.md

Modificados (algunos ya eran archivos sin registrar):

- src/app/_layout.web.tsx
- src/components/SightingLocationMap.web.tsx
- src/components/SightingLocationMap.web.css
- src/components/CameraCaptureHost.web.tsx
- src/services/location.web.ts
- src/services/camera.web.ts
- src/services/readPhotoCaptureTime.web.ts
- src/screens/CameraScreen.tsx
- src/screens/LocationScreen.tsx
- src/screens/PhotoReviewScreen.tsx
- tests/webAdapters.test.cjs
- docs/expo-web-equivalence.md

Las pantallas compartidas importan adaptadores: en nativo los mensajes se devuelven literalmente, los ajustes siguen habilitados y AppAlert es una referencia a Alert. No se han cambiado mapas nativos, cámara nativa ni reglas de validación.

## Comprobaciones

- TypeScript sin errores.
- Tests: 34 casos correctos. Incluyen datos JPEG/EXIF reales en File, fechas inválidas, HTTP sin solicitud de permisos, timeout y respuesta tardía, cancelación y confirmación de diálogos, adaptadores nativos y el efecto real del componente de mapa con Leaflet/DOM simulados.
- Exportación web con 14 rutas correcta.
- Bundles Android e iOS correctos. No equivale a una prueba en dispositivos.
- Expo conserva avisos sobre recursos de CSS de Leaflet que no se usan y sobre require dinámico opcional de exifr. No impiden las exportaciones.
- No se ha accedido a cámara/GPS reales ni enviado avistamientos al backend en estas pruebas.

## Prueba local en Android

Usar un origen HTTPS con certificado confiable. No basta con escribir https delante de la IP si el servidor solo sirve HTTP.

Alternativa de desarrollo por USB con Chrome: configurar port forwarding del puerto 8081 del teléfono a localhost:8081 del ordenador y abrir http://localhost:8081 en Chrome Android. Requiere preparar previamente la depuración USB y autorizar el ordenador desde el teléfono. No se ha configurado automáticamente ni cambiado la seguridad del navegador. La guía oficial explica los pasos:
https://developer.chrome.com/docs/devtools/remote-debugging/local-server

Iniciar Expo con npx expo start --web y recargar la pestaña después de cambiar de origen. Los permisos pertenecen al origen nuevo. El puerto debe coincidir con el anunciado por Expo.

## Pruebas manuales pendientes

1. HTTP por IP local: mostrar aviso de conexión segura necesaria; galería, selección manual y formulario siguen disponibles. No esperar GPS/cámara en este flujo.
2. HTTPS o localhost mediante USB: permitir GPS, comprobar centrado inicial y botón; denegar y comprobar aviso, reintento y selección manual.
3. Seleccionar punto, pulsar recentrado y confirmar que solo cambia la vista y el punto azul. Explorar mientras llega GPS y verificar que una respuesta automática no desplaza el mapa. No mostrar números.
4. Cámara: GPS válido → Abrir cámara → foto → revisión. Probar cancelar, repetir, error de apertura y GPS impreciso. El navegador decide cómo ofrece la cámara; no se ha implementado acceso directo al sensor con getUserMedia.
5. Galería con original de fecha conocida, copia sin EXIF y archivo grande: mostrar fecha original cuando exista y permitir introducirla cuando falte. No se ha inspeccionado el original concreto mencionado por el usuario.
6. Descartar: Cancelar conserva el borrador; Descartar elimina y vuelve al inicio una sola vez. Comprobar avisos de error al repetir foto, cierre con teclado y lector de pantalla.
7. Verificar los mismos flujos en Android/iOS nativos, y Safari móvil para compatibilidad web.

Referencias: Expo SDK 58 ImagePicker (https://docs.expo.dev/versions/v58.0.0/sdk/imagepicker/), Geolocation (https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition), Alert de React Native (https://reactnative.dev/docs/alert).
