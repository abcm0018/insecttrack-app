import { AppNotice } from '@/components/AppNotice';
import { ColorsApp } from '@/constants/theme';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

type HelpButtonProps = {
    title: string;
    message: string;
    disabled?: boolean;
};

export function HelpButton({ title, message, disabled = false }: HelpButtonProps) {
    const [visible, setVisible] = useState(false);

    return (
        <>
            <Pressable
                style={({ pressed }) => [
                    styles.button,
                    (pressed || disabled) && styles.dimmed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Ayuda sobre ${title.toLowerCase()}`}
                accessibilityHint="Abre una ventana informativa"
                accessibilityState={{ disabled }}
                disabled={disabled}
                onPress={() => setVisible(true)}
            >
                <SymbolView
                    name={{
                        ios: 'questionmark.circle',
                        android: 'help_outline',
                        web: 'help_outline',
                    }}
                    size={26}
                    tintColor={ColorsApp.primary}
                    accessible={false}
                />
            </Pressable>
            <AppNotice
                visible={visible}
                title={title}
                message={message}
                variant="info"
                onClose={() => setVisible(false)}
            />
        </>
    );
}

const styles = StyleSheet.create({
    button: {
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dimmed: {
        opacity: 0.6,
    },
});
