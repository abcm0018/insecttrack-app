import * as ImagePicker from 'expo-image-picker';
import type { CameraPermissionResult, CameraResult } from '@/types/camera';
import { readPhotoCaptureTime } from './readPhotoCaptureTime.web';

type CaptureRequest = { id: number; finish: (result: CameraResult) => void };
let pending: CaptureRequest | null = null;
let nextId = 0;
const listeners = new Set<() => void>();
export const getCameraRequest = () => pending;
export const getServerCameraRequest = () => null;
export function subscribeCameraRequest(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export async function checkCameraPermission(): Promise<CameraPermissionResult> {
    // Un input capture lo gestiona el navegador/SO, no los permisos nativos de Expo.
    return typeof document === 'undefined' || !globalThis.isSecureContext
        ? { status: 'error' } : { status: 'granted' };
    // granted indica disponibilidad del selector, no un permiso de sensor de cámara.
}

export function capturePhoto(): Promise<CameraResult> {
    if (typeof document === 'undefined' || pending) return Promise.resolve({ status: 'error' });
    return new Promise((resolve) => {
        const request: CaptureRequest = {
            id: ++nextId,
            finish(result) {
                if (pending !== request) {
                    if (result.status === 'captured') URL.revokeObjectURL(result.photo.uri);
                    return;
                }
                pending = null;
                listeners.forEach((listener) => listener());
                resolve(result);
            },
        };
        pending = request;
        listeners.forEach((listener) => listener());
    });
}

// Solo se invoca desde una pulsación del componente web, sin esperar al GPS aquí.
export async function captureFromUserGesture(): Promise<CameraResult> {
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
