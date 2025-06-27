import React, { ChangeEvent, useEffect, useState, useCallback, useRef } from 'react';
import { Combobox, InlineField, Input, Stack } from '@grafana/ui';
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

  const onQueryTextChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange({ ...query, queryText: event.target.value });
    },
    [query, onChange]
  );

  const onConstantChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const newConstant = parseFloat(event.target.value);
      console.log('Constant changed to:', newConstant);
      onChange({ ...query, constant: newConstant });
      // executes the query
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const onMidiInputChange = useCallback(
    (value: any) => {
      onChange({ ...query, midiInput: midiInputs.find((input) => input.name === value.label) });
      onRunQuery();
    },
    [query, onChange, onRunQuery, midiInputs]
  );

  const { queryText, constant, midiInput } = query;

  console.log('midiInput', midiInput);

  return (
    <Stack gap={0}>
      <InlineField label="MIDI Inputs">
        <Combobox
          placeholder="Select MIDI Input"
          options={midiInputs.map((input) => ({ label: input.name || input.id, value: input.id }))}
          onChange={onMidiInputChange}
          value={midiInput?.name || ''}
        />
      </InlineField>
      <InlineField label="Constant">
        <Input
          id="query-editor-constant"
          onChange={onConstantChange}
          value={constant}
          width={8}
          type="number"
          step="0.1"
        />
      </InlineField>
      <InlineField label="Query Text" labelWidth={16} tooltip="Not used yet">
        <Input
          id="query-editor-query-text"
          onChange={onQueryTextChange}
          value={queryText || ''}
          required
          placeholder="Enter a query"
        />
      </InlineField>
    </Stack>
  );
}
