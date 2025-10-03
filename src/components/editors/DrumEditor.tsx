import React from 'react';
import { InstrumentEditorProps } from '../../instruments/Instrument';
import { MidiInputField } from '../shared/MidiInputField';

export function DrumEditor({ query, onChange, onRunQuery, midiInputs }: InstrumentEditorProps) {
  const handleMidiInputChange = (option: any) => {
    onChange({ ...query, midiInput: option?.value || '' });
    onRunQuery();
  };

  return (
    <>
      <MidiInputField midiInputs={midiInputs} value={query.midiInput} onChange={handleMidiInputChange} />
    </>
  );
}
