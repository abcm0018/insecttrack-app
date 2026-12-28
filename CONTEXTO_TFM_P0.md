# Contexto compacto: primer prototipo P0 del TFM

**Tema:** plataforma de participación ciudadana para comunicar avistamientos de insectos invasores, con especial atención a la avispa oriental (*Vespa orientalis*). No confundirla con la avispa asiática (*Vespa velutina*).

## Alcance aprobado para estudiar e implementar en P0

- **Front-end:** React Native con Expo; app móvil primero. Compatibilidad web con React Native Web como estudio pendiente de validación.
- **Participación:** acceso sin cuenta obligatoria para comunicar un avistamiento.
- **Flujo ciudadano, en este orden:** inicio -> obtener ubicación geográfica automática válida -> abrir cámara nativa -> previsualizar la foto y aceptarla o repetirla -> elegir `individuo adulto` o `nido` y añadir observaciones opcionales -> enviar al servidor de pruebas -> mostrar confirmación real o error.
- **Ubicación:** requerida antes de abrir la cámara; manejar denegaciones, fallos y reintentos. Introducción manual pendiente de consulta.
- **Cámara:** abrir la interfaz del sistema operativo, **no crear una cámara personalizada**. Biblioteca candidata `expo-image-picker` y `launchCameraAsync()` (verificar la documentación/versión instalada). Sin acceso a galería en P0.
- **Envío:** foto, latitud, longitud, fecha y hora, tipo de avistamiento y observaciones opcionales a un receptor mínimo de prueba. No afirmar persistencia definitiva si el servidor solo confirma recepción.
- **Errores y pruebas:** permisos, falta de GPS, cancelación de captura, repetir foto, datos obligatorios, fallo de red y respuesta del servidor. Probar la cámara en un teléfono físico cuando sea posible.
- **Diseño:** móvil, claro y sencillo, verde y tonos neutros; AR-05 ACTUALIZADO es referencia visual, con exigencia de reproducción exacta. P03 representa abrir la cámara nativa; no es una pantalla propia.

## Fuera del alcance P0

- Registro y autenticación completos, roles, paneles científicos y administrativos, mapas, trampas, historial personal, exportación científica e integración del clasificador real.
- Elección final de framework de back-end, base de datos o despliegue: reservar para la segunda reunión con los tutores.

## Contexto de fases posteriores, solo para no diseñar contradicciones

- Perfiles: visitante anónimo, usuario registrado, investigador y administrador. Investigador valida y organiza datos; administrador gestiona cuentas, trampas y borrado definitivo.
- Servicio externo de IA proporcionado por investigadores. Si falla, conservar avistamientos y permitir clasificación posterior; decisión provisional: no validar científicamente sin predicción automática utilizable.
- Solo publicar observaciones autorizadas, preservando la privacidad; conservar fotografías y coordenadas originales protegidas.
- Fotografías como ficheros independientes, no BLOB; Darwin Core / Darwin Core Archive son referencias de interoperabilidad para fases futuras.

## Documentación original prioritaria

1. Propuesta oficial del TFM (objetivos académicos).
2. `primeros requisitos.pdf` (reunión de tutores).
3. `TFM_AR-01_Actores_perfiles_y_permisos.docx`.
4. `TFM_AR-02_Requisitos_funcionales_y_no_funcionales.docx`.
5. `TFM_AR-03_Casos_de_uso_y_flujos_de_funcionamiento.docx`.
6. `TFM_AR-05_Diseno_de_interfaces_y_prototipos_ACTUALIZADO.docx`.
7. `TFM_INV-01_Estandares_datasets_biodiversidad.docx`.

Los documentos de análisis son versiones de trabajo; las decisiones de diseño no sustituyen la validación posterior de los profesores. Si el sistema no puede leer un PDF o DOCX, pedir un extracto o versión de texto, no suponer el contenido.
