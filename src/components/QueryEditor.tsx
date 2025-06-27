import React, { ChangeEvent, useEffect, useState } from 'react';
import { Combobox, InlineField, Input, Stack, Switch } from '@grafana/ui';
import { QueryEditorProps } from '@grafana/data';
import { DataSource } from '../datasource';
import { MyDataSourceOptions, MyQuery } from '../types';

type Props = QueryEditorProps<DataSource, MyQuery, MyDataSourceOptions>;

export function QueryEditor({ query, onChange, onRunQuery }: Props) {
  const [midiInputs, setMidiInputs] = useState<MIDIInput[]>([]);

  // Trigger initial query when component mounts
  useEffect(() => {
    console.log('QueryEditor mounted, triggering initial query');
    onRunQuery();
  }, [onRunQuery]);

  // Request MIDI access
  useEffect(() => {
    navigator.requestMIDIAccess().then((access) => {
      const inputs = access.inputs.values();

      setMidiInputs(Array.from(inputs));
    });
  }, []);

  const onQueryTextChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange({ ...query, queryText: event.target.value });
  };

  const onConstantChange = (event: ChangeEvent<HTMLInputElement>) => {
    const newConstant = parseFloat(event.target.value);
    console.log('Constant changed to:', newConstant);
    onChange({ ...query, constant: newConstant });
    // executes the query
    onRunQuery();
  };

  const { queryText, constant, midiInput, drumMode } = query;

  return (
    <Stack gap={0}>
      <InlineField label="MIDI Inputs">
        <Combobox
          placeholder="Select MIDI Input"
          options={midiInputs.map((input) => ({ label: input.name || input.id, value: input.id }))}
          onChange={(value) => {
            onChange({ ...query, midiInput: midiInputs.find((input) => input.id === value.value) });
            onRunQuery();
          }}
          value={midiInput?.id || ''}
        />
      </InlineField>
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
