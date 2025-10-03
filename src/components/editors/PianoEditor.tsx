import React, { useCallback } from 'react';
import { Field, Combobox, ComboboxOption } from '@grafana/ui';
import { InstrumentEditorProps } from '../../instruments/Instrument';
import { FieldRangeField } from '../shared/FieldRangeField';

export function PianoEditor({ query, onChange, onRunQuery, midiInputs }: InstrumentEditorProps) {
  const updateInstrumentSettings = useCallback(
    (key: string, value: any) => {
      const newSettings = { ...query.instrumentSettings, [key]: value };
      onChange({ ...query, instrumentSettings: newSettings });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const handleMidiInputChange = useCallback(
    (option: ComboboxOption) => {
      onChange({ ...query, midiInput: option?.value || '' });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const currentSettings = query.instrumentSettings || {};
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
      <FieldRangeField
        value={currentSettings.fieldRange}
        onChange={(range) => updateInstrumentSettings('fieldRange', range)}
      />
    </>
  );
}
