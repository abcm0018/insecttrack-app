import { AppNotice } from '@/components/AppNotice';
import { LOCATION_PROBLEM_MESSAGES, LOCATION_PROBLEM_TITLES } from '@/constants/location';
import { ColorsApp } from '@/constants/theme';
import { openDeviceSettings } from '@/services/devicesSettings';
import { obtainLocation } from '@/services/location';
import { useSighting } from '@/hooks/useSighting';
import { ROUTES } from '@/navigation/routes';
import { styles } from '@/services/sightingLocation';
import { initialGalleryLocation, hasValidGalleryCoordinates as hasValidCoordinates, type GallerySelectionOrigin } from '@/services/galleryLocationSelection';

import type { LocationResult, SightingLocation } from '@/types/location';
import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';

type Coordinates =
    Extract<SightingLocation, { source: 'manual' }>['coords'];

// Vista inicial orientativa. No representa un lugar seleccionado.
const INITIAL_REGION = {
    latitude: 40,
    longitude: -4,
    latitudeDelta: 12,
    longitudeDelta: 12,
};

export default function SightingLocationScreen() {
    const { draft, saveDraft } = useSighting();
    const [readyMapKey, setReadyMapKey] = useState<string | null>(null);

    const mapRef = useRef<MapView | null>(null);
    const [isLocating, setIsLocating] = useState(false);

    const [referenceCoordinates, setReferenceCoordinates] =
        useState<Coordinates | null>(null);

    const [problem, setProblem] =
        useState<Extract<LocationResult, { ok: false }> | null>(null);
    const [noticeVisible, setNoticeVisible] = useState(false);
    const [settingsOpenFailed, setSettingsOpenFailed] = useState(false);

    const initialSelection = initialGalleryLocation(draft);
    const initialLatitude = initialSelection.coordinates?.latitude ?? null;
    const initialLongitude = initialSelection.coordinates?.longitude ?? null;
    const initialOrigin = initialSelection.origin;
    const photoUri = draft?.photo.uri;
    const mapKey = `${photoUri}:${initialLatitude}:${initialLongitude}`;
    const isMapReady = readyMapKey === mapKey;
    const selectionOrigin = useRef<GallerySelectionOrigin>(initialOrigin);
    const [selectedCoordinates, setSelectedCoordinates] =
        useState<Coordinates | null>(() => initialSelection.coordinates);
    const initialRegion = initialSelection.coordinates
        ? { ...initialSelection.coordinates, latitudeDelta: 0.02, longitudeDelta: 0.02 }
        : INITIAL_REGION;

    const canUseMap =
        draft?.photoSource === 'gallery' &&
        draft.photoAccepted === true;

    const canConfirm =
        canUseMap &&
        isMapReady &&
        hasValidCoordinates(selectedCoordinates);
    const originalExifCoordinates = draft?.photoSource === 'gallery' &&
        draft.photoLocationProposal?.source === 'exif' &&
        draft.photoLocationProposal.status === 'pending-confirmation' &&
        hasValidCoordinates(draft.photoLocationProposal.coords)
        ? draft.photoLocationProposal.coords : null;
    const canRestoreOriginal = originalExifCoordinates !== null && selectedCoordinates !== null &&
        (selectedCoordinates.latitude !== originalExifCoordinates.latitude ||
            selectedCoordinates.longitude !== originalExifCoordinates.longitude);

    const screenFocused = useRef(false);
    const focusGeneration = useRef(0);
    const requestInProgress = useRef(false);
    const openingSettings = useRef(false);
    const waitingForSettings = useRef(false);
    const leftForSettings = useRef(false);
    const foregroundAction = useRef<(() => void) | null>(null);
    const initialLocationRequestedRef = useRef(false);
    const userInteractedRef = useRef(selectedCoordinates !== null);
    const mapTouchPendingRef = useRef(false);

    useFocusEffect(useCallback(() => {
        if (!photoUri) return;
        screenFocused.current = true;
        const initial = initialLatitude !== null && initialLongitude !== null
            ? { latitude: initialLatitude, longitude: initialLongitude } : null;
        setSelectedCoordinates(initial);
        selectionOrigin.current = initialOrigin;
        userInteractedRef.current = initial !== null;
        mapTouchPendingRef.current = false;
        mapRef.current?.animateToRegion(initial
            ? { ...initial, latitudeDelta: 0.02, longitudeDelta: 0.02 } : INITIAL_REGION, 0);
        if (__DEV__) console.log('[MAP] Inicialización móvil', { origin: initialOrigin, coordinates: initial });
        setNoticeVisible(false);
        setIsLocating(requestInProgress.current);

        return () => {
            screenFocused.current = false;
            focusGeneration.current += 1;
            waitingForSettings.current = false;
            leftForSettings.current = false;
            foregroundAction.current = null;
        };
    }, [photoUri, initialLatitude, initialLongitude, initialOrigin]));

    function handleBack() {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace(ROUTES.photoReview);
        }
    }

    const locateAndCenter = useCallback(
        async (automatic: boolean) => {
            if (
                !isMapReady || !canUseMap || !screenFocused.current ||
                requestInProgress.current || openingSettings.current
            ) {
                return;
            }

            // AppNotice ejecuta la acción después del cierre nativo en iOS.
            if (AppState.currentState !== 'active') {
                foregroundAction.current = () => { void locateAndCenter(automatic); };
                return;
            }

            requestInProgress.current = true;
            const generation = focusGeneration.current;
            waitingForSettings.current = false;
            leftForSettings.current = false;
            foregroundAction.current = null;
            mapTouchPendingRef.current = false;
            setIsLocating(true);
            setSettingsOpenFailed(false);
            setNoticeVisible(false);

            try {
                // Referencia orientativa: no aplica los requisitos de una captura.
                const result = await obtainLocation();
                if (!screenFocused.current || generation !== focusGeneration.current) {
                    return;
                }

                const applyResult = () => {
                    if (!screenFocused.current || generation !== focusGeneration.current) {
                        return;
                    }
                    if (!result.ok) {
                        setProblem(result);
                        setNoticeVisible(true);
                        return;
                    }

                    const { latitude, longitude } = result.location.coords;
                    const coordinates = { latitude, longitude };
                    setProblem(null);
                    setNoticeVisible(false);
                    setReferenceCoordinates(coordinates);

                    mapTouchPendingRef.current = false;
                    if (automatic) {
                        // Nunca desplaza una vista explorada ni una selección EXIF.
                        if (!userInteractedRef.current) {
                            mapRef.current?.animateToRegion({
                                ...coordinates,
                                latitudeDelta: 0.01,
                                longitudeDelta: 0.01,
                            }, 500);
                        }
                        return;
                    }

                    if (selectedCoordinates) {
                        const longitudeDelta = ((selectedCoordinates.longitude - longitude + 540) % 360) - 180;
                        const latitudeSpan = Math.abs(selectedCoordinates.latitude - latitude);
                        const longitudeSpan = Math.abs(longitudeDelta);
                        const centerLongitude = ((longitude + longitudeDelta / 2 + 540) % 360) - 180;
                        mapRef.current?.animateToRegion({
                            latitude: (latitude + selectedCoordinates.latitude) / 2,
                            longitude: centerLongitude,
                            latitudeDelta: Math.max(0.01, latitudeSpan * 1.4),
                            longitudeDelta: Math.max(0.01, longitudeSpan * 1.4),
                        }, 500);
                    } else {
                        mapRef.current?.animateToRegion({
                            ...coordinates,
                            latitudeDelta: 0.01,
                            longitudeDelta: 0.01,
                        }, 500);
                    }
                };

                if (AppState.currentState === 'active') {
                    applyResult();
                } else {
                    foregroundAction.current = applyResult;
                }
            } finally {
                requestInProgress.current = false;
                if (screenFocused.current) {
                    setIsLocating(false);
                }
            }
        },
        [canUseMap, isMapReady, selectedCoordinates]
    );

    const checkSettingsReturn = useCallback(() => {
        if (
            !screenFocused.current || AppState.currentState !== 'active' ||
            !waitingForSettings.current || !leftForSettings.current ||
            openingSettings.current || requestInProgress.current
        ) {
            return;
        }
        waitingForSettings.current = false;
        leftForSettings.current = false;
        void locateAndCenter(true);
    }, [locateAndCenter]);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', (nextState) => {
            if (!screenFocused.current) {
                return;
            }
            if (nextState !== 'active') {
                if (waitingForSettings.current) {
                    leftForSettings.current = true;
                }
                return;
            }
            const action = foregroundAction.current;
            foregroundAction.current = null;
            action?.();
            checkSettingsReturn();
        });
        return () => subscription.remove();
    }, [checkSettingsReturn]);

    async function handleOpenSettings() {
        if (!screenFocused.current || openingSettings.current || requestInProgress.current) {
            return;
        }
        if (AppState.currentState !== 'active') {
            foregroundAction.current = () => { void handleOpenSettings(); };
            return;
        }
        const generation = focusGeneration.current;
        openingSettings.current = true;
        waitingForSettings.current = true;
        leftForSettings.current = false;
        setSettingsOpenFailed(false);
        try {
            const opened = await openDeviceSettings(
                problem?.reason === 'services-disabled' ? 'location' : 'application'
            );
            if (!screenFocused.current || generation !== focusGeneration.current) {
                return;
            }
            if (!opened) {
                waitingForSettings.current = false;
                leftForSettings.current = false;
                setSettingsOpenFailed(true);
                setNoticeVisible(true);
            }
        } finally {
            openingSettings.current = false;
            if (generation === focusGeneration.current) {
                checkSettingsReturn();
            }
        }
    }

    const permissionBlocked = problem?.reason === 'permission-denied' &&
        problem.canAskAgain === false;
    const needsSettings = problem?.reason === 'services-disabled' || permissionBlocked;
    const manualInstructions = problem?.reason === 'services-disabled'
        ? Platform.OS === 'ios'
            ? 'Abre Ajustes > Privacidad y seguridad > Localización y activa la localización. Después vuelve a la aplicación.'
            : 'Abre los ajustes del dispositivo, busca Ubicación y actívala. Después vuelve a la aplicación.'
        : 'Abre los ajustes de esta aplicación y permite el acceso a la ubicación mientras la utilizas. Después vuelve a la aplicación.';
    const noticeMessage = settingsOpenFailed
        ? `No hemos podido abrir los ajustes. ${manualInstructions}`
        : problem?.reason === 'services-disabled'
            ? 'La ubicación del dispositivo está desactivada. Actívala para centrar el mapa en tu posición actual y facilitar la selección del lugar del avistamiento.' +
                (Platform.OS === 'ios' ? ` ${manualInstructions} El botón abre los ajustes de esta aplicación.` : '')
            : permissionBlocked
                ? 'El permiso está bloqueado. Habilita el acceso a la ubicación en los ajustes de la aplicación. También puedes seleccionar el lugar manualmente.'
                : problem
                    ? `${LOCATION_PROBLEM_MESSAGES[problem.reason]} Puedes seleccionar el lugar manualmente en el mapa.`
                    : '';

    useEffect(() => {
        if (
            !canUseMap ||
            !isMapReady ||
            initialLocationRequestedRef.current
        ) {
            return;
        }

        initialLocationRequestedRef.current = true;
        void locateAndCenter(true);
    }, [canUseMap, isMapReady, locateAndCenter]);

    function handleLocateUser() {
        userInteractedRef.current = true;
        mapTouchPendingRef.current = false;

        if (!isLocating) {
            void locateAndCenter(false);
        }
    }

    function selectFromMapTouch(coordinates: Coordinates) {
        // Un evento del mapa, por sí solo, no basta para seleccionar.
        if (!mapTouchPendingRef.current) {
            return;
        }

        // Consumir el toque evita procesar dos veces el evento
        // del marcador y su propagación al mapa.
        mapTouchPendingRef.current = false;

        if (!hasValidCoordinates(coordinates)) {
            return;
        }

        userInteractedRef.current = true;
        selectionOrigin.current = selectionOrigin.current.startsWith('exif') ? 'exif-adjusted' : 'manual';
        setSelectedCoordinates({ ...coordinates });
        if (__DEV__) console.log('[MAP] Marcador móvil modificado', { origin: selectionOrigin.current, coordinates });
    }

    function handleRestoreOriginal() {
        if (!canRestoreOriginal || !originalExifCoordinates) return;
        selectionOrigin.current = 'exif';
        userInteractedRef.current = true;
        mapTouchPendingRef.current = false;
        const restoredCoordinates = { ...originalExifCoordinates };
        setSelectedCoordinates(restoredCoordinates);
        mapRef.current?.animateToRegion({
            ...restoredCoordinates,
            latitudeDelta: 0.02,
            longitudeDelta: 0.02,
        }, 500);
    }

    function handleConfirm() {
        if (
            !isMapReady ||
            draft?.photoSource !== 'gallery' ||
            !draft.photoAccepted ||
            !hasValidCoordinates(selectedCoordinates)
        ) {
            return;
        }

        if (__DEV__) {
            console.log('[LOCATION] Confirmación móvil', { origin: selectionOrigin.current, coordinates: selectedCoordinates });
            console.log('[DRAFT] Propuesta EXIF conservada tras confirmar');
        }
        saveDraft({
            ...draft,
            location: {
                source: 'manual',
                coords: {
                    latitude: selectedCoordinates.latitude,
                    longitude: selectedCoordinates.longitude,
                },
            },
        });

        router.navigate(ROUTES.sighting);
    }

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={[styles.content, styles.compactContent]}
            >
                <View style={styles.header}>
                    <Pressable
                        style={styles.backButton}
                        accessibilityRole="button"
                        accessibilityLabel="Volver a revisar la fotografía"
                        onPress={handleBack}
                    >
                        <SymbolView
                            name={{
                                ios: 'chevron.left',
                                android: 'chevron_left',
                                web: 'chevron_left',
                            }}
                            size={26}
                            tintColor={ColorsApp.text}
                            accessible={false}
                        />
                    </Pressable>

                    <Text
                        style={styles.title}
                        accessibilityRole="header"
                    >
                        ¿Dónde viste la avispa?
                    </Text>
                </View>

                {!canUseMap ? (
                    <Text style={styles.message}>
                        Primero selecciona y acepta una fotografía
                        de la galería.
                    </Text>
                ) : (
                    <>
                        <Text style={styles.message}>
                            Toca el mapa para señalar el lugar del avistamiento con la mayor precisión posible.
                        </Text>

                        <View style={styles.mapFrame}>
                            <MapView
                                key={mapKey}
                                ref={mapRef}
                                style={styles.map}
                                provider={PROVIDER_GOOGLE}
                                initialRegion={initialRegion}
                                showsUserLocation={false}
                                showsMyLocationButton={false}
                                toolbarEnabled={false}
                                onMapReady={() => setReadyMapKey(mapKey)}
                                onTouchStart={() => {
                                    userInteractedRef.current = true;
                                    mapTouchPendingRef.current = true;
                                }}
                                onTouchCancel={() => {
                                    mapTouchPendingRef.current = false;
                                }}
                                onPanDrag={() => {
                                    userInteractedRef.current = true;
                                    mapTouchPendingRef.current = false;
                                }}
                                onPress={(event) => {
                                    const { action, coordinate } = event.nativeEvent;

                                    if (
                                        action !== undefined &&
                                        action !== "press" &&
                                        action !== "marker-press"
                                    ) {
                                        return;
                                    }

                                    selectFromMapTouch(coordinate);
                                }}
                                onMarkerPress={(event) => {
                                    selectFromMapTouch(event.nativeEvent.coordinate);
                                }}
                                moveOnMarkerPress={false}
                            >
                                {referenceCoordinates !== null && (
                                    <Marker
                                        coordinate={referenceCoordinates}
                                        pinColor="blue"
                                    />
                                )}
                                {selectedCoordinates !== null && (
                                    <Marker
                                        coordinate={selectedCoordinates}
                                        pinColor={ColorsApp.primary}
                                    />
                                )}
                            </MapView>

                            <Pressable
                                style={[
                                    styles.recenterButton,
                                    (!isMapReady || isLocating) && styles.disabled,
                                ]}
                                accessibilityRole="button"
                                accessibilityLabel={
                                    isLocating
                                        ? 'Obteniendo tu ubicación'
                                        : 'Centrar en mi ubicación'
                                }
                                accessibilityHint="Centra el mapa sin seleccionar el lugar del avistamiento"
                                accessibilityState={{
                                    disabled: !isMapReady || isLocating,
                                    busy: isLocating,
                                }}
                                disabled={!isMapReady || isLocating}
                                onPressIn={() => {
                                    userInteractedRef.current = true;
                                    mapTouchPendingRef.current = false;
                                }}
                                onPress={handleLocateUser}
                            >
                                {isLocating ? (
                                    <ActivityIndicator
                                        size="small"
                                        color={ColorsApp.primary}
                                    />
                                ) : (
                                    <SymbolView
                                        name={{
                                            ios: 'location.viewfinder',
                                            android: 'my_location',
                                            web: 'my_location',
                                        }}
                                        size={26}
                                        tintColor={ColorsApp.primary}
                                        accessible={false}
                                    />
                                )}
                            </Pressable>

                            <View
                                style={styles.mapLegend}
                                pointerEvents="none"
                                accessible
                                accessibilityLabel="Azul: tu posición GPS aproximada. Verde: lugar del avistamiento seleccionado."
                            >
                                <View style={styles.legendItem}>
                                    <View style={[styles.legendDot, styles.legendGpsDot]} />
                                    <Text style={styles.legendText}>Tu GPS</Text>
                                </View>

                                <View style={styles.legendItem}>
                                    <View style={[styles.legendDot, styles.legendSightingDot]} />
                                    <Text style={styles.legendText}>Avistamiento</Text>
                                </View>
                            </View>
                        </View>

                        {/* Conserva la altura del estado sin mostrarlo ni anunciarlo hasta seleccionar. */}
                        <View
                            style={[
                                styles.selectionStatus,
                                selectedCoordinates === null && styles.hiddenStatus,
                            ]}
                            accessibilityElementsHidden={selectedCoordinates === null}
                            importantForAccessibility={
                                selectedCoordinates === null ? 'no-hide-descendants' : 'auto'
                            }
                            pointerEvents="none"
                        >
                            <SymbolView
                                name={{
                                    ios: 'checkmark.circle',
                                    android: 'check_circle',
                                    web: 'check_circle',
                                }}
                                size={20}
                                tintColor={ColorsApp.primary}
                                accessible={false}
                            />
                            <Text
                                style={[styles.message, styles.selectionStatusText]}
                                accessibilityLiveRegion={
                                    selectedCoordinates === null ? 'none' : 'polite'
                                }
                            >
                                Ubicación seleccionada
                            </Text>
                        </View>
                        {canRestoreOriginal && (
                            <Pressable
                                style={styles.restoreLocationLink}
                                accessibilityRole="button"
                                accessibilityLabel="Restaurar ubicación original"
                                onPress={handleRestoreOriginal}
                            >
                                <SymbolView
                                    name={{
                                        ios: 'arrow.uturn.backward',
                                        android: 'undo',
                                        web: 'undo',
                                    }}
                                    size={16}
                                    tintColor={ColorsApp.primary}
                                    accessible={false}
                                />
                                <Text style={styles.restoreLocationLinkText}>Restaurar ubicación original</Text>
                            </Pressable>
                        )}
                    </>
                )}
            </ScrollView>

            {canUseMap && (
                <View style={styles.footer}>
                    <Pressable
                        style={[
                            styles.button,
                            !canConfirm && styles.disabled,
                        ]}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !canConfirm }}
                        disabled={!canConfirm}
                        onPress={handleConfirm}
                    >
                        <Text style={styles.buttonText}>
                            Confirmar ubicación
                        </Text>
                    </Pressable>
                </View>
            )}
            <AppNotice
                visible={noticeVisible && problem !== null}
                title={settingsOpenFailed
                    ? 'Abre los ajustes manualmente'
                    : problem ? LOCATION_PROBLEM_TITLES[problem.reason] : ''}
                message={noticeMessage}
                variant={problem?.reason === 'invalid-coordinates' ||
                    problem?.reason === 'unavailable' ? 'error' : 'warning'}
                onClose={() => setNoticeVisible(false)}
                primaryAction={settingsOpenFailed ? undefined : {
                    label: needsSettings
                        ? problem?.reason === 'services-disabled' && Platform.OS === 'android'
                            ? 'Abrir ajustes de ubicación'
                            : 'Abrir ajustes de la app'
                        : problem?.reason === 'permission-denied' ? 'Solicitar permiso' : 'Reintentar',
                    onPress: () => {
                        if (needsSettings) {
                            void handleOpenSettings();
                        } else {
                            void locateAndCenter(true);
                        }
                    },
                }}
            />
        </SafeAreaView>
    );
}
