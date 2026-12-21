export type SightingDatePickerProps = {
    initialDate: string | null;
    disabled: boolean;
    onConfirm: (localDate: string) => void;
};

// Conserva la implementación que utilizaba el formulario nativo.
// Metro selecciona el archivo .web.tsx en el navegador.
export { SightingDatePicker } from './SightingDatePicker.android';
