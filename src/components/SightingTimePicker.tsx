export type SightingTimePickerProps = {
    initialTime: string | null;
    disabled: boolean;
    onConfirm: (localTime: string) => void;
    onRemove: () => void;
};

// Conserva la implementación que utilizaba el formulario nativo.
// Metro selecciona el archivo .web.tsx en el navegador.
export { SightingTimePicker } from './SightingTimePicker.android';
