import React, { useCallback } from 'react';
import { InstrumentEditorProps } from '../../instruments/Instrument';
import { FieldRangeField } from '../shared/FieldRangeField';
import { MidiInputField } from '../shared/MidiInputField';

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
    (option: any) => {
      onChange({ ...query, midiInput: option?.value || '' });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const currentSettings = query.instrumentSettings || {};

  return (
    <>
      <MidiInputField midiInputs={midiInputs} value={query.midiInput} onChange={handleMidiInputChange} />
      <FieldRangeField
        value={currentSettings.fieldRange}
        onChange={(range) => updateInstrumentSettings('fieldRange', range)}
      />
    </>
  );
}
