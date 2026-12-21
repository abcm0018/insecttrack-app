import type * as Location from 'expo-location';

const MAX_PHOTO_LOCATION_AGE_MS = 15 * 60 * 1000;
const MAX_PHOTO_LOCATION_ACCURACY_METERS = 100;

export function isValidPhotoLocation(
    location: Location.LocationObject,
    now = Date.now()
): boolean {
    const { latitude, longitude, accuracy } = location.coords;
    const age = now - location.timestamp;

    return (
        Number.isFinite(latitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        Number.isFinite(longitude) &&
        longitude >= -180 &&
        longitude <= 180 &&
        Number.isFinite(age) &&
        age >= 0 &&
        age <= MAX_PHOTO_LOCATION_AGE_MS &&
        accuracy !== null &&
        Number.isFinite(accuracy) &&
        accuracy >= 0 &&
        accuracy <= MAX_PHOTO_LOCATION_ACCURACY_METERS
    );
}

