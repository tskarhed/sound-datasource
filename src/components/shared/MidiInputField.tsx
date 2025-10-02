import React from 'react';
import { Field, Combobox, ComboboxOption } from '@grafana/ui';

interface MidiInputFieldProps {
  midiInputs: MIDIInput[];
  value?: string;
  onChange: (value: ComboboxOption) => void;
}

/**
 * Shared MIDI input field component
 */
export const MidiInputField: React.FC<MidiInputFieldProps> = ({ midiInputs, value, onChange }) => {
  const options = midiInputs.map((input) => ({ value: input.name || input.id }));

  return (
    <Field label="MIDI Input">
      <Combobox placeholder="Select MIDI Input" options={options} onChange={onChange} value={value} />
    </Field>
  );
};
