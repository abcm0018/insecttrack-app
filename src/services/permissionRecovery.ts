import type { LocationProblem } from '@/types/location';
export const canOpenNativeSettings = true;
export const permissionActionLabel = (label: string) => label;
export const locationPermissionMessage = (_reason: LocationProblem | undefined, message: string) => message;
export const cameraPermissionMessage = (message: string) => message;
