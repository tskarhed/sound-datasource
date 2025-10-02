import React, { useCallback } from 'react';
import { Field, Combobox, ComboboxOption } from '@grafana/ui';
import { MyQuery } from '../types';

interface DrumEditorProps {
  query: MyQuery;
  onChange: (query: MyQuery) => void;
  onRunQuery: () => void;
  midiInputs: MIDIInput[];
}

export const DrumEditor: React.FC<DrumEditorProps> = ({ query, onChange, onRunQuery, midiInputs }) => {
  const onMidiInputChange = useCallback(
    (value: ComboboxOption) => {
      onChange({ ...query, midiInput: value.value });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  return (
    <div className="drum-editor">
      <Field label="MIDI Input">
        <Combobox
          placeholder="Select MIDI Input"
          options={midiInputs.map((input) => ({ value: input.name || input.id }))}
          onChange={onMidiInputChange}
          value={query.midiInput}
        />
      </Field>
    </div>
  );
};
