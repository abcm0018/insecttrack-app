import { SightingLocationMap, type ManualCoordinates } from '@/components/SightingLocationMap.web';
import { ColorsApp } from '@/constants/theme';
import { useSighting } from '@/hooks/useSighting';
import { ROUTES } from '@/navigation/routes';
import { styles } from '@/services/sightingLocation';
import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

function hasValidCoordinates(coordinates: ManualCoordinates | null): coordinates is ManualCoordinates {
    return coordinates !== null &&
        Number.isFinite(coordinates.latitude) && Math.abs(coordinates.latitude) <= 90 &&
        Number.isFinite(coordinates.longitude) && Math.abs(coordinates.longitude) <= 180;
}

export default function SightingLocationScreen() {
    const { draft, saveDraft } = useSighting();
    const [focused, setFocused] = useState(false);
    const [isMapReady, setIsMapReady] = useState(false);
    const [selectedCoordinates, setSelectedCoordinates] = useState<ManualCoordinates | null>(null);
    const [initialCoordinates, setInitialCoordinates] = useState<ManualCoordinates | null>(null);
    const canUseMap = draft?.photoSource === 'gallery' && draft.photoAccepted === true;
    const savedLatitude = draft?.location?.source === 'manual' ? draft.location.coords.latitude : null;
    const savedLongitude = draft?.location?.source === 'manual' ? draft.location.coords.longitude : null;

    useFocusEffect(useCallback(() => {
        const saved = canUseMap && savedLatitude !== null && savedLongitude !== null
            ? { latitude: savedLatitude, longitude: savedLongitude } : null;
        const initial = hasValidCoordinates(saved) ? saved : null;
        // Volver sin confirmar descarta la selección provisional, igual que cancelar.
        setInitialCoordinates(initial);
        setSelectedCoordinates(initial);
        setIsMapReady(false);
        setFocused(true);
        return () => setFocused(false);
    }, [canUseMap, savedLatitude, savedLongitude]));

    const canConfirm = canUseMap && isMapReady && hasValidCoordinates(selectedCoordinates);
    const handleSelect = useCallback((coordinates: ManualCoordinates) => {
        if (hasValidCoordinates(coordinates)) setSelectedCoordinates(coordinates);
    }, []);

    function handleBack() {
        if (router.canGoBack()) router.back();
        else router.replace(ROUTES.photoReview);
    }

    function handleConfirm() {
        if (!isMapReady || draft?.photoSource !== 'gallery' ||
            !draft.photoAccepted || !hasValidCoordinates(selectedCoordinates)) return;
        saveDraft({
            ...draft,
            location: { source: 'manual', coords: { ...selectedCoordinates } },
        });
        router.navigate(ROUTES.sighting);
    }

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, styles.compactContent]}>
                <View style={styles.header}>
                    <Pressable
                        style={styles.backButton}
                        accessibilityRole="button"
                        accessibilityLabel="Volver a revisar la fotografía"
                        onPress={handleBack}
                    >
                        <SymbolView name={{ web: 'chevron_left' }} size={26} tintColor={ColorsApp.text} accessible={false} />
                    </Pressable>
                    <Text style={styles.title} accessibilityRole="header">¿Dónde viste la avispa?</Text>
                </View>
                {!canUseMap ? (
                    <Text style={styles.message}>Primero selecciona y acepta una fotografía de la galería.</Text>
                ) : (
                    <>
                        <Text style={styles.message}>
                            Toca el mapa para señalar el lugar del avistamiento con la mayor precisión posible.
                            Puedes tocar otro punto o arrastrar el marcador para modificarlo.
                        </Text>
                        <View style={styles.mapFrame}>
                            {focused && (
                                <SightingLocationMap
                                    initialCoordinates={initialCoordinates}
                                    onSelect={handleSelect}
                                    onReadyChange={setIsMapReady}
                                />
                            )}
                        </View>
                        <Text style={[styles.message, styles.selectionStatusText]} accessibilityLiveRegion="polite">
                            {selectedCoordinates
                                ? 'Ubicación seleccionada'
                                : 'Aún no has seleccionado una ubicación.'}
                        </Text>
                    </>
                )}
            </ScrollView>
            {canUseMap && (
                <View style={styles.footer}>
                    <Pressable
                        style={[styles.button, !canConfirm && styles.disabled]}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !canConfirm }}
                        disabled={!canConfirm}
                        onPress={handleConfirm}
                    >
                        <Text style={styles.buttonText}>Confirmar ubicación</Text>
                    </Pressable>
                </View>
            )}
        </SafeAreaView>
    );
}
