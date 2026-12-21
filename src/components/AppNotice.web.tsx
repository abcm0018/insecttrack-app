import { ColorsApp } from '@/constants/theme';
import { styles } from '@/styles/appNotice';
import { SymbolView } from 'expo-symbols';
import {
    AccessibilityInfo,
    Modal,
    Pressable,
    ScrollView,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type AppNoticeProps = {
    visible: boolean;
    title: string;
    message: string;
    variant?: 'warning' | 'error' | 'info';
    onClose: () => void;
    primaryAction?: {
        label: string;
        onPress: () => void;
    };
};

export function AppNotice({
    visible,
    title,
    message,
    variant = 'warning',
    onClose,
    primaryAction,
}: AppNoticeProps) {
    function handlePrimaryPress() {
        onClose();
        primaryAction?.onPress();
    }

    const isWarning = variant === 'warning';
    const isInfo = variant === 'info';

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            onRequestClose={onClose}
            onShow={() => {
                AccessibilityInfo.announceForAccessibility(
                    `${title}. ${message}`
                );
            }}
        >
            <SafeAreaView style={styles.backdrop}>
                <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={styles.content}
                >
                    <View
                        style={styles.card}
                        accessibilityViewIsModal
                        onAccessibilityEscape={onClose}
                    >
                        <View
                            style={[
                                styles.iconCircle,
                                isInfo
                                    ? styles.infoCircle
                                    : isWarning
                                        ? styles.warningCircle
                                        : styles.errorCircle,
                            ]}
                        >
                            <SymbolView
                                name={{
                                    ios: isInfo ? 'questionmark.circle' : 'exclamationmark.triangle.fill',
                                    android: isInfo ? 'help_outline' : 'warning',
                                    web: isInfo ? 'help_outline' : 'warning',
                                }}
                                size={30}
                                tintColor={
                                    isInfo ? ColorsApp.primary : isWarning ? '#805500' : '#B3261E'
                                }
                                accessible={false}
                            />
                        </View>

                        <Text
                            style={styles.title}
                            accessibilityRole="header"
                        >
                            {title}
                        </Text>

                        <Text style={styles.message}>
                            {message}
                        </Text>

                        <Pressable
                            style={styles.primaryButton}
                            accessibilityRole="button"
                            onPress={handlePrimaryPress}
                        >
                            <Text style={styles.primaryButtonText}>
                                {primaryAction?.label ?? 'Entendido'}
                            </Text>
                        </Pressable>

                        {primaryAction && (
                            <Pressable
                                style={styles.secondaryButton}
                                accessibilityRole="button"
                                accessibilityLabel="Cerrar aviso"
                                onPress={onClose}
                            >
                                <Text style={styles.secondaryButtonText}>
                                    Ahora no
                                </Text>
                            </Pressable>
                        )}
                    </View>
                </ScrollView>
            </SafeAreaView>
        </Modal>
    );
}