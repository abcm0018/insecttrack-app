import type { LocationProblem } from '@/types/location';
import { getWebLocationMessage } from './location.web';
export const canOpenNativeSettings = false;
export const permissionActionLabel = (_label: string) => 'Reintentar';
export const locationPermissionMessage = (reason: LocationProblem | undefined, _message: string) =>
    getWebLocationMessage({ ok: false, reason: reason ?? 'unavailable' });
export const cameraPermissionMessage = (_message: string) => !globalThis.isSecureContext
    ? 'Abre InsectTrack mediante HTTPS para utilizar la cámara y la ubicación desde el móvil.'
    : 'No se ha podido acceder a la cámara. Permite el acceso a la cámara para este sitio en los ajustes del navegador y comprueba los permisos del navegador en el teléfono. Cierra otras aplicaciones que estén utilizando la cámara y vuelve a intentarlo.';
