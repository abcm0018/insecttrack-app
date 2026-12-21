import type { LocationResult } from '@/types/location';
import type { LocationObject } from 'expo-location';
import { isValidPhotoLocation } from './photoLocationValidation';
export { isValidPhotoLocation } from './photoLocationValidation';

type WebLocationReason = 'insecure-context' | 'unsupported' | 'permission-prompt' |
    'permission-query-unavailable' | 'permission-denied' | 'timeout' | 'position-unavailable';
export type WebLocationResult = LocationResult & { webReason?: WebLocationReason };

export function getWebLocationMessage(result: Extract<WebLocationResult, { ok: false }>): string {
    if (!globalThis.isSecureContext || result.webReason === 'insecure-context') {
        return 'El navegador bloquea la ubicación en esta conexión. Abre InsectTrack mediante HTTPS. La dirección IP del ordenador por HTTP no permite usar el GPS desde el móvil.';
    }
    if (result.webReason === 'unsupported') return 'Este navegador no dispone de geolocalización.';
    if (result.webReason === 'timeout') return 'La ubicación está tardando demasiado. Comprueba la ubicación del teléfono y vuelve a intentarlo en un lugar con mejor recepción.';
    if (result.webReason === 'permission-prompt' || result.webReason === 'permission-query-unavailable') {
        return 'Para centrar el mapa en tu posición, pulsa Solicitar permiso y permite la ubicación cuando lo pida el navegador.';
    }
    if (result.reason === 'permission-denied') {
        return 'Permite la ubicación en los permisos de este sitio en tu navegador y comprueba que la ubicación del teléfono está activada. Después pulsa Reintentar. El navegador no puede abrir esos ajustes automáticamente.';
    }
    if (result.reason === 'invalid-coordinates') return 'No hemos obtenido una ubicación reciente y suficientemente precisa. Comprueba que tienes activada la ubicación precisa y vuelve a intentarlo.';
    return 'No hemos podido obtener tu ubicación. Comprueba la ubicación del teléfono, los permisos del navegador y vuelve a intentarlo.';
}

export async function obtainLocation({ requestPermission = true, forPhoto = false }: {
    requestPermission?: boolean;
    forPhoto?: boolean;
} = {}): Promise<WebLocationResult> {
    if (!globalThis.isSecureContext) return { ok: false, reason: 'unavailable', webReason: 'insecure-context' };
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
        return { ok: false, reason: 'unavailable', webReason: 'unsupported' };
    }
    if (!requestPermission) {
        try {
            const permission = await navigator.permissions.query({ name: 'geolocation' });
            if (permission.state !== 'granted') return {
                ok: false, reason: 'permission-denied', canAskAgain: permission.state === 'prompt',
                webReason: permission.state === 'prompt' ? 'permission-prompt' : 'permission-denied',
            };
        } catch {
            return { ok: false, reason: 'permission-denied', canAskAgain: true, webReason: 'permission-query-unavailable' };
        }
    }
    return new Promise((resolve) => {
        let settled = false;
        const finish = (result: WebLocationResult) => {
            if (settled) return;
            settled = true;
            clearTimeout(watchdog);
            resolve(result);
        };
        // Algunos navegadores no cuentan el tiempo del diálogo de permisos en timeout.
        const watchdog = setTimeout(() => finish({ ok: false, reason: 'unavailable', webReason: 'timeout' }), 25_000);
        try {
            navigator.geolocation.getCurrentPosition((position) => {
                const { coords, timestamp } = position;
                const location: LocationObject = { timestamp, coords: {
                    latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy,
                    altitude: coords.altitude, altitudeAccuracy: coords.altitudeAccuracy,
                    heading: coords.heading, speed: coords.speed,
                } };
                if (!Number.isFinite(coords.latitude) || Math.abs(coords.latitude) > 90 ||
                    !Number.isFinite(coords.longitude) || Math.abs(coords.longitude) > 180 ||
                    (forPhoto && !isValidPhotoLocation(location))) {
                    finish({ ok: false, reason: 'invalid-coordinates' });
                } else finish({ ok: true, location });
            }, (error) => finish(error.code === 1
                ? { ok: false, reason: 'permission-denied', canAskAgain: false, webReason: 'permission-denied' }
                : { ok: false, reason: 'unavailable', webReason: error.code === 3 ? 'timeout' : 'position-unavailable' }),
            { enableHighAccuracy: true, maximumAge: forPhoto ? 0 : 60_000, timeout: 20_000 });
        } catch {
            finish({ ok: false, reason: 'unavailable', webReason: 'position-unavailable' });
        }
    });
}
