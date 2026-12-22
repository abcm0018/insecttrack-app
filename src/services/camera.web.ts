import * as ImagePicker from 'expo-image-picker';
import type { CameraPermissionResult, CameraResult } from '@/types/camera';
import { readPhotoCaptureTime } from './readPhotoCaptureTime.web';

type CaptureRequest = {
    id: number;
    phase: 'permission' | 'ready' | 'opening';
    open: () => void;
    cancel: () => void;
};
let pending: CaptureRequest | null = null;
let nextId = 0;
const listeners = new Set<() => void>();
export const getCameraRequest = () => pending;
export const getServerCameraRequest = () => null;
export function subscribeCameraRequest(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
function publish(request: CaptureRequest | null) {
    pending = request;
    listeners.forEach((listener) => listener());
}

export async function checkCameraPermission(): Promise<CameraPermissionResult> {
    if (!globalThis.isSecureContext || typeof navigator === 'undefined'
        || !navigator.mediaDevices?.getUserMedia) return { status: 'error' };
    try {
        // El navegador conserva sus permisos. No simulamos una concesión con ImagePicker.
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: 'environment' } },
        });
        // También se libera si el usuario canceló mientras esperaba el permiso.
        stream.getTracks().forEach((track) => track.stop());
        return { status: 'granted' };
    } catch (error) {
        const name = (error as { name?: string })?.name;
        return name === 'NotAllowedError' || name === 'SecurityError'
            ? { status: 'permission-denied', canAskAgain: false }
            : { status: 'error' };
    }
}

export function capturePhoto(): Promise<CameraResult> {
    if (typeof document === 'undefined' || pending) return Promise.resolve({ status: 'error' });
    return new Promise((resolve) => {
        let settled: CameraResult | null = null;
        let phase: CaptureRequest['phase'] = 'permission';
        const request: CaptureRequest = {
            id: ++nextId,
            phase,
            open() {
                if (settled || phase !== 'ready') return;
                phase = 'opening';
                // Sin await previo: conserva la activación de la segunda pulsación.
                const capture = captureFromUserGesture();
                publish({ ...request, phase });
                void capture.then(finish);
            },
            cancel() { finish({ status: 'cancelled' }); },
        };
        function finish(result: CameraResult) {
            if (settled) {
                if (result !== settled && result.status === 'captured') URL.revokeObjectURL(result.photo.uri);
                return;
            }
            settled = result;
            window.removeEventListener('popstate', request.cancel);
            window.removeEventListener('pagehide', request.cancel);
            publish(null);
            resolve(result);
        }
        window.addEventListener('popstate', request.cancel);
        window.addEventListener('pagehide', request.cancel);
        // No cancelar en visibilitychange: la cámara del sistema puede ocultar la pestaña.
        publish(request);
        void checkCameraPermission().then((permission) => {
            if (settled) return;
            if (permission.status !== 'granted') { finish(permission); return; }
            phase = 'ready';
            if (navigator.userActivation?.isActive) request.open();
            else publish({ ...request, phase });
        });
    });
}

async function captureFromUserGesture(): Promise<CameraResult> {
    try {
        const result = await ImagePicker.launchCameraAsync({
            cameraType: ImagePicker.CameraType.back,
            mediaTypes: ['images'], allowsEditing: false, quality: 1,
        });
        const captureReturnedAt = new Date().toISOString();
        if (result.canceled) return { status: 'cancelled' };
        const photo = result.assets[0];
        if (!photo?.uri) return { status: 'error' };
        return {
            status: 'captured', photo, captureReturnedAt,
            photoCaptureTime: await readPhotoCaptureTime(photo.file),
        };
    } catch {
        return { status: 'error' };
    }
}
