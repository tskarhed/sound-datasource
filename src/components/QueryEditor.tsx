import React, { useEffect, useState, useCallback } from 'react';
import { Combobox, Field, RangeSlider, Stack } from '@grafana/ui';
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
    (value: any) => {
      onChange({ ...query, midiInput: midiInputs.find((input) => input.name === value.label) });
      onRunQuery();
    },
    [query, onChange, onRunQuery, midiInputs]
  );

  const handleFieldRangeChange = useCallback(
    (value: number[]) => {
      onChange({ ...query, fieldRange: value });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const { midiInput } = query;

  //console.log('midiInput', midiInput);

  return (
    <Stack gap={1} direction="column" width={50}>
      <Field label="MIDI Inputs">
        <Combobox
          placeholder="Select MIDI Input"
          options={midiInputs.map((input) => ({ label: input.name || input.id, value: input.id }))}
          onChange={onMidiInputChange}
          value={midiInput?.name || ''}
        />
      </Field>

      <Field label="Published field range">
        <RangeSlider min={0} max={127} value={query.fieldRange || [21, 108]} onChange={handleFieldRangeChange} />
      </Field>
    </Stack>
  );
}
