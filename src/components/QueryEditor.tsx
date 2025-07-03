import React, { useEffect, useState, useCallback } from 'react';
import {
  Combobox,
  ComboboxOption,
  InlineField,
  Field,
  RangeSlider,
  Stack,
  Switch,
  RadioButtonGroup,
} from '@grafana/ui';
import { QueryEditorProps } from '@grafana/data';
import { DataSource } from '../datasource';
import { InputMode, MicrophoneSettings, MyDataSourceOptions, MyQuery } from '../types';

type Props = QueryEditorProps<DataSource, MyQuery, MyDataSourceOptions>;

export function QueryEditor({ query, onChange, onRunQuery }: Props) {
  const [inputMode, setInputMode] = useState<InputMode>(InputMode.Piano);
  const [midiInputs, setMidiInputs] = useState<MIDIInput[]>([]);

  // Request MIDI access
  useEffect(() => {
    navigator.requestMIDIAccess().then((access) => {
      const inputs = access.inputs.values();
      setMidiInputs(Array.from(inputs));
    });

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        console.log('Microphone access granted');
      })
      .catch((error) => {
        console.error('Error accessing microphone', error);
      });
  }, []);

  useEffect(() => {
    console.log('Initializing microphone');

    if (query.inputMode === InputMode.Microphone) {
      // console.log('Initializing microphone');
      // const mic = new UserMedia();
      // mic.open();
    }
  }, [query.inputMode]);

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

  const onInputModeChange = useCallback(
    (value: InputMode) => {
      onChange({ ...query, drumMode: value === InputMode.Drum, inputMode: value });
      setInputMode(value);
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  return (
    <Stack gap={1} direction="column" width={50}>
      <Field label="Input Mode">
        <RadioButtonGroup
          options={Object.values(InputMode).map((mode) => ({ label: mode, value: mode }))}
          onChange={onInputModeChange}
          value={inputMode}
        />
      </Field>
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

const MicrophoneSettings = (props: { settings: MicrophoneSettings }) => {
  return <div>MicrphoneSettings</div>;
};
