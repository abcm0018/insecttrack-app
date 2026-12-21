import { ColorsApp } from '@/constants/theme';
import { styles } from '@/styles/sighting';
import { useState } from 'react';
import { Text, View } from 'react-native';
import type { SightingDatePickerProps } from './SightingDatePicker';

function localToday(date: Date): string {
    return [
        String(date.getFullYear()).padStart(4, '0'),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0'),
    ].join('-');
}

export function SightingDatePicker({
    initialDate,
    disabled,
    onConfirm,
}: SightingDatePickerProps) {
    const [focused, setFocused] = useState(false);
    const [calendarLimit, setCalendarLimit] = useState(
        () => localToday(new Date()),
    );

    const label = initialDate === null
        ? 'Indicar una fecha'
        : 'Cambiar fecha';

    function refreshCalendarLimit() {
        setCalendarLimit(localToday(new Date()));
    }

    return (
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
                <Text style={styles.timeOptionText}>
                    {label}
                </Text>
            </View>

            <input
                type="date"
                aria-label={label}
                value={
                    initialDate && initialDate <= calendarLimit
                        ? initialDate
                        : ''
                }
                max={calendarLimit}
                disabled={disabled}
                onPointerDown={refreshCalendarLimit}
                onFocus={() => {
                    refreshCalendarLimit();
                    setFocused(true);
                }}
                onBlur={() => setFocused(false)}
                onChange={(event) => {
                    const input = event.currentTarget;
                    const localDate = input.value;

                    if (
                        disabled ||
                        !input.validity.valid ||
                        !/^\d{4}-\d{2}-\d{2}$/.test(localDate) ||
                        localDate > localToday(new Date())
                    ) {
                        return;
                    }

                    onConfirm(localDate);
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
    );
}