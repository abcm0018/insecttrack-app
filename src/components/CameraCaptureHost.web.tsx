import { captureFromUserGesture, getCameraRequest, getServerCameraRequest, subscribeCameraRequest } from '@/services/camera.web';
import { styles } from '@/styles/appNotice';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

function CapturePrompt({ request }: { request: NonNullable<ReturnType<typeof getCameraRequest>> }) {
    const [busy, setBusy] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const opening = useRef(false);
    useEffect(() => {
        const cancel = () => request.finish({ status: 'cancelled' });
        window.addEventListener('popstate', cancel);
        window.addEventListener('pagehide', cancel);
        return () => {
            window.removeEventListener('popstate', cancel);
            window.removeEventListener('pagehide', cancel);
        };
    }, [request]);

    function openCamera() {
        if (opening.current) return;
        opening.current = true;
        setBusy(true);
        setErrorMessage(null);
        // No AppNotice: su acción diferida puede perder la activación del usuario.
        void captureFromUserGesture().then((result) => {
            if (getCameraRequest() !== request) {
                request.finish(result);
                return;
            }
            if (result.status === 'error' || result.status === 'permission-denied') {
                opening.current = false;
                setBusy(false);
                setErrorMessage('No se ha podido abrir la cámara. Revisa los permisos del navegador en el teléfono y pulsa Abrir cámara para reintentar.');
            } else request.finish(result);
        });
    }

    return (
        <Modal visible transparent animationType="none" onRequestClose={() => request.finish({ status: 'cancelled' })}>
            <SafeAreaView style={styles.backdrop}>
                <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
                    <View style={styles.card}>
                        <Text style={styles.title} accessibilityRole="header">Hacer fotografía</Text>
                        <Text style={styles.message}>
                            La ubicación está preparada. Pulsa Abrir cámara para fotografiar el avistamiento.
                            Si el navegador ofrece varias opciones, elige Cámara.
                        </Text>
                        {errorMessage && <Text style={styles.message} accessibilityLiveRegion="polite">{errorMessage}</Text>}
                        <Pressable style={styles.primaryButton} accessibilityRole="button" disabled={busy}
                            accessibilityState={{ disabled: busy, busy }} onPress={openCamera}>
                            <Text style={styles.primaryButtonText}>{busy ? 'Cámara en curso…' : 'Abrir cámara'}</Text>
                        </Pressable>
                        <Pressable style={styles.secondaryButton} accessibilityRole="button"
                            onPress={() => request.finish({ status: 'cancelled' })}>
                            <Text style={styles.secondaryButtonText}>Cancelar</Text>
                        </Pressable>
                    </View>
                </ScrollView>
            </SafeAreaView>
        </Modal>
    );
}

export function CameraCaptureHost() {
    const request = useSyncExternalStore(subscribeCameraRequest, getCameraRequest, getServerCameraRequest);
    return request ? <CapturePrompt key={request.id} request={request} /> : null;
}
