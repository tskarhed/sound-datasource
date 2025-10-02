import React, { useCallback } from 'react';
import { Field, Combobox, ComboboxOption, RangeSlider } from '@grafana/ui';
import { MyQuery } from '../types';
import { midiNoteToNoteName } from '../utils/constants';

interface PianoEditorProps {
  query: MyQuery;
  onChange: (query: MyQuery) => void;
  onRunQuery: () => void;
  midiInputs: MIDIInput[];
}

export const PianoEditor: React.FC<PianoEditorProps> = ({ query, onChange, onRunQuery, midiInputs }) => {
  const onMidiInputChange = useCallback(
    (value: ComboboxOption) => {
      onChange({ ...query, midiInput: value.value });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const handleFieldRangeChange = useCallback(
    (value?: number[]) => {
      // Fallback to default value if value is not provided
      if (!value) {
        value = [21, 108];
      }

      // Ensure min is always smaller than max
      const [min, max] = value;
      if (min >= max) {
        // If min >= max, swap them
        value = [max, min];
      }

      onChange({ ...query, fieldRange: value });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  return (
    <div className="piano-editor">
      <Field label="MIDI Input">
        <Combobox
          placeholder="Select MIDI Input"
          options={midiInputs.map((input) => ({ value: input.name || input.id }))}
          onChange={onMidiInputChange}
          value={query.midiInput}
        />
      </Field>

      <Field
        label="Published field range"
        description={`${midiNoteToNoteName(query.fieldRange?.[0] || 21)} to ${midiNoteToNoteName(
          query.fieldRange?.[1] || 108
        )}`}
      >
        <RangeSlider
          min={21}
          max={108}
          value={query.fieldRange || [21, 108]}
          onAfterChange={handleFieldRangeChange}
          formatTooltipResult={(value) => midiNoteToNoteName(value)}
        />
      </Field>
    </div>
  );
};
