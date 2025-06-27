import React, { useEffect, useState, useCallback } from 'react';
import { Combobox, ComboboxOption, InlineField, Field, RangeSlider, Stack, Switch } from '@grafana/ui';
import { QueryEditorProps } from '@grafana/data';
import { DataSource } from '../datasource';
import { MyDataSourceOptions, MyQuery } from '../types';

type Props = QueryEditorProps<DataSource, MyQuery, MyDataSourceOptions>;

export function QueryEditor({ query, onChange, onRunQuery }: Props) {
  const [midiInputs, setMidiInputs] = useState<MIDIInput[]>([]);

  // Request MIDI access
  useEffect(() => {
    navigator.requestMIDIAccess().then((access) => {
      const inputs = access.inputs.values();
      setMidiInputs(Array.from(inputs));
    });
  }, []);

  const onMidiInputChange = useCallback(
    (value: ComboboxOption) => {
      onChange({ ...query, midiInput: value.value });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const handleFieldRangeChange = useCallback(
    (value: number[]) => {
      onChange({ ...query, fieldRange: value });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const { midiInput, drumMode } = query;

  return (
    <Stack gap={1} direction="column" width={50}>
      <Field label="MIDI Inputs">
        <Combobox
          placeholder="Select MIDI Input"
          options={midiInputs.map((input) => ({ value: input.name || input.id }))}
          onChange={onMidiInputChange}
          value={midiInput}
        />
      </Field>

      <Field label="Published field range">
        <RangeSlider min={0} max={127} value={query.fieldRange || [21, 108]} onChange={handleFieldRangeChange} />
      </Field>
      <InlineField label="Drum Mode" tooltip="Toggle between piano and drum sounds">
        <Switch
          value={drumMode || false}
          onChange={(event) => {
            const checked = event.currentTarget.checked;
            console.log('Drum mode changed to:', checked);
            onChange({ ...query, drumMode: checked });
            onRunQuery();
          }}
        />
      </InlineField>
    </Stack>
  );
}
