import type { LocationProblem } from '@/types/location';
import { getWebLocationMessage } from './location.web';
export const canOpenNativeSettings = false;
export const permissionActionLabel = (_label: string) => 'Reintentar';
export const locationPermissionMessage = (reason: LocationProblem | undefined, _message: string) =>
    getWebLocationMessage({ ok: false, reason: reason ?? 'unavailable' });
export const cameraPermissionMessage = (_message: string) => !globalThis.isSecureContext
    ? 'Abre InsectTrack mediante HTTPS para obtener la ubicación necesaria antes de hacer la fotografía. La IP del ordenador por HTTP no permite ese acceso desde el móvil.'
    : 'Pulsa Abrir cámara para utilizar el selector del navegador. La apertura y los permisos de cámara los gestiona el navegador junto con Android o iOS. Si se bloquea, revisa los permisos del navegador en el teléfono y vuelve a intentarlo.';
