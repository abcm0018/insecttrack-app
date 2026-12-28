// El contexto de rutas también puede inspeccionar _layout.web.tsx al compilar nativo.
// La resolución por plataforma impide incluir cámara DOM y EXIF web en Hermes.
export function CameraCaptureHost() {
    return null;
}
