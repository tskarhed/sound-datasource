import React from 'react';
import { Field, Combobox, ComboboxOption } from '@grafana/ui';
import { InstrumentEditorProps } from '../../instruments/Instrument';

export function DrumEditor({ query, onChange, onRunQuery, midiInputs }: InstrumentEditorProps) {
  const handleMidiInputChange = (option: ComboboxOption) => {
    onChange({ ...query, midiInput: option?.value || '' });
    onRunQuery();
  };

  const options = midiInputs.map((input) => ({
    label: input.name || input.id,
    value: input.name || input.id,
  }));

  return (
    <>
      <Field label="MIDI Input" description="Select the MIDI input device">
        <Combobox
          placeholder="Select MIDI Input"
          options={options}
          value={query.midiInput}
          onChange={handleMidiInputChange}
        />
      </Field>
    </>
  );
}
