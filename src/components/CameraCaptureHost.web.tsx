import { ColorsApp } from '@/constants/theme';
import { getCameraRequest, getServerCameraRequest, subscribeCameraRequest } from '@/services/camera.web';
import { styles } from '@/styles/appNotice';
import { usePathname } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

function CameraActions({ request }: { request: NonNullable<ReturnType<typeof getCameraRequest>> }) {
    const pathname = usePathname();
    const origin = useRef(pathname);
    const mounted = useRef(false);
    const { cancel } = request;
    const [recoveryPhase, setRecoveryPhase] = useState<typeof request.phase | null>(null);
    useEffect(() => {
        if (pathname !== origin.current) cancel();
    }, [pathname, cancel]);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            // No cancelar por la repetición de efectos de StrictMode.
            queueMicrotask(() => { if (!mounted.current) cancel(); });
        };
    }, [cancel]);

    useEffect(() => {
        if (request.phase === 'ready') return;
        // Solo revela una salida manual si el navegador no entrega un resultado.
        // No cancela ni altera la operación de cámara.
        const timeout = setTimeout(() => setRecoveryPhase(request.phase), 20_000);
        return () => clearTimeout(timeout);
    }, [request.phase]);

    const showRecovery = request.phase !== 'ready' && recoveryPhase === request.phase;
    if (request.phase !== 'ready' && !showRecovery) return null;

    return (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={{ backgroundColor: ColorsApp.white }}>
            <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: 16, gap: 8 }}>
                {request.phase === 'ready' && (
                    <Pressable style={styles.primaryButton} accessibilityRole="button" onPress={request.open}
                        accessibilityHint="Abre la cámara del teléfono con los permisos ya comprobados">
                        <Text style={styles.primaryButtonText}>Abrir cámara</Text>
                    </Pressable>
                )}
                {showRecovery && (
                    <Pressable style={styles.secondaryButton} accessibilityRole="button" onPress={cancel}>
                        <Text style={styles.secondaryButtonText}>Cancelar captura</Text>
                    </Pressable>
                )}
            </View>
        </SafeAreaView>
    );
}

export function CameraCaptureHost() {
    const request = useSyncExternalStore(subscribeCameraRequest, getCameraRequest, getServerCameraRequest);
    return request ? <CameraActions key={request.id} request={request} /> : null;
}
