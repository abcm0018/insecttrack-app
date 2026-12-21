import { Platform } from 'react-native';

export function getApiBaseUrl(): string {
    const isWeb = Platform.OS === 'web';

    const baseUrl = isWeb
        ? process.env.EXPO_PUBLIC_WEB_API_URL?.trim()
        : process.env.EXPO_PUBLIC_API_URL?.trim();

    if (!baseUrl) {
        throw new Error(
            isWeb
                ? 'Falta configurar EXPO_PUBLIC_WEB_API_URL.'
                : 'Falta configurar EXPO_PUBLIC_API_URL.'
        );
    }

    return baseUrl;
}