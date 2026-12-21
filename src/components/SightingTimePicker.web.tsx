import { ColorsApp } from '@/constants/theme';
import { styles } from '@/styles/sighting';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { SightingTimePickerProps } from './SightingTimePicker';

export function SightingTimePicker({
    initialTime,
    disabled,
    onConfirm,
    onRemove,
}: SightingTimePickerProps) {
    const [focused, setFocused] = useState(false);
    const label = initialTime === null
        ? 'También recuerdo la hora'
        : 'Cambiar hora: ' + initialTime;

    return (
        <>
            <div
                style={{
                    position: 'relative',
                    borderRadius: styles.timeOption.borderRadius,
                    outline: focused && !disabled
                        ? `2px solid ${ColorsApp.primary}`
                        : undefined,
                    outlineOffset: 2,
                }}
            >
                <View
                    style={[
                        styles.timeOption,
                        disabled && styles.disabledButton,
                    ]}
                    pointerEvents="none"
                    aria-hidden
                >
                    <Text style={styles.timeOptionText}>{label}</Text>
                </View>
                <input
                    type="time"
                    aria-label={label}
                    value={initialTime?.slice(0, 5) ?? ''}
                    step={60}
                    disabled={disabled}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    onChange={(event) => {
                        const input = event.currentTarget;
                        if (
                            disabled ||
                            !input.validity.valid ||
                            !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.value)
                        ) return;

                        onConfirm(input.value);
                    }}
                    style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        boxSizing: 'border-box',
                        margin: 0,
                        padding: 0,
                        border: 0,
                        opacity: 0,
                        fontSize: 16,
                        cursor: disabled ? 'default' : 'pointer',
                    }}
                />
            </div>
            {initialTime !== null && (
                <Pressable
                    style={[
                        styles.timeOption,
                        disabled && styles.disabledButton,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ disabled }}
                    disabled={disabled}
                    onPress={onRemove}
                >
                    <Text style={styles.timeOptionText}>
                        Dejar solo el día, sin hora
                    </Text>
                </Pressable>
            )}
        </>
    );
}
