import { ColorsApp } from '@/constants/theme';
import { dismissAlert, getAlert, getServerAlert, respondToAlert, subscribeAlert } from '@/services/appAlert.web';
import { styles } from '@/styles/appNotice';
import { useSyncExternalStore } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function AppAlertHost() {
    const request = useSyncExternalStore(subscribeAlert, getAlert, getServerAlert);
    if (!request) return null;
    return (
        <Modal visible transparent animationType="none" onRequestClose={() => dismissAlert(request.id)}>
            <SafeAreaView style={styles.backdrop}>
                <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
                    <View style={styles.card} accessibilityViewIsModal>
                        <Text style={styles.title} accessibilityRole="header">{request.title}</Text>
                        <Text style={styles.message}>{request.message}</Text>
                        {request.buttons.map((button, index) => (
                            <Pressable key={index} accessibilityRole="button"
                                style={[
                                    button.style === 'cancel' ? styles.secondaryButton : styles.primaryButton,
                                    { marginTop: 8 },
                                    button.style === 'destructive' && { backgroundColor: ColorsApp.danger },
                                ]}
                                onPress={() => respondToAlert(request.id, index)}>
                                <Text style={button.style === 'cancel' ? styles.secondaryButtonText : styles.primaryButtonText}>
                                    {button.text}
                                </Text>
                            </Pressable>
                        ))}
                    </View>
                </ScrollView>
            </SafeAreaView>
        </Modal>
    );
}
