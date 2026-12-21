import type { AlertButton, AlertOptions } from 'react-native';
type Request = { id: number; title: string; message?: string; buttons: AlertButton[]; options?: AlertOptions };
const queue: Request[] = [];
let nextId = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
export const getAlert = () => queue[0] ?? null;
export const getServerAlert = () => null;
export function subscribeAlert(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
export const AppAlert = {
    alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
        queue.push({ id: ++nextId, title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }], options });
        emit();
    },
};
export function respondToAlert(id: number, index: number) {
    const request = getAlert();
    if (!request || request.id !== id || !request.buttons[index]) return;
    queue.shift();
    emit();
    request.buttons[index].onPress?.();
}
export function dismissAlert(id: number) {
    const request = getAlert();
    if (!request || request.id !== id) return;
    const cancelIndex = request.buttons.findIndex((button) => button.style === 'cancel');
    if (cancelIndex >= 0) respondToAlert(id, cancelIndex);
    else if (request.options?.cancelable) {
        queue.shift(); emit(); request.options.onDismiss?.();
    }
}
