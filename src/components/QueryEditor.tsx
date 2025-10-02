import React, { useEffect, useState, useCallback } from 'react';
import { Combobox, ComboboxOption, Field, RangeSlider, Stack, RadioButtonGroup, Input } from '@grafana/ui';
import { QueryEditorProps } from '@grafana/data';
import { DataSource } from '../datasource';
import { DEFAULT_QUERY, InputMode, MicrophoneSettings, MyDataSourceOptions, MyQuery } from '../types';

type Props = QueryEditorProps<DataSource, MyQuery, MyDataSourceOptions>;

export function QueryEditor({ query: initialQuery, onChange, onRunQuery }: Props) {
  const [inputMode, setInputMode] = useState<InputMode>(InputMode.Piano);
  const [midiInputs, setMidiInputs] = useState<MIDIInput[]>([]);

  const query = initialQuery ?? DEFAULT_QUERY;

  // Sync local state with query changes
  useEffect(() => {
    if (query.inputMode && query.inputMode !== inputMode) {
      setInputMode(query.inputMode);
    }
  }, [query.inputMode, inputMode]);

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
    (value?: number[]) => {
      // Fallback to default value if value is not provided
      if (!value) {
        value = [21, 108];
      }
      onChange({ ...query, fieldRange: value });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const { midiInput } = query;

  const onInputModeChange = useCallback(
    (value: InputMode) => {
      onChange({ ...query, inputMode: value });
      setInputMode(value);
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const handleMicrophoneSettingsChange = useCallback(
    (settings: MicrophoneSettings) => {
      onChange({ ...query, microphoneSettings: settings });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  if (query === undefined) {
    return <p>Query is undefined</p>;
  }

  return (
    <Stack gap={1} direction="column" width={50}>
      <Field label="Input Mode">
        <RadioButtonGroup
          options={Object.values(InputMode).map((mode) => ({ label: mode, value: mode }))}
          onChange={onInputModeChange}
          value={inputMode}
        />
      </Field>
      {inputMode === InputMode.Microphone && (
        <MicrophoneSettingsForm
          settings={query.microphoneSettings ?? { fftSize: 128, minFrequency: 100, maxFrequency: 8000 }}
          onChange={handleMicrophoneSettingsChange}
        />
      )}
      {inputMode !== InputMode.Microphone && (
        <Field label="MIDI Input">
          <Combobox
            placeholder="Select MIDI Input"
            options={midiInputs.map((input) => ({ value: input.name || input.id }))}
            onChange={onMidiInputChange}
            value={midiInput}
          />
        </Field>
      )}
      {inputMode === InputMode.Piano && (
        <Field label="Published field range">
          <RangeSlider
            min={21}
            max={108}
            value={query.fieldRange || [21, 108]}
            //onChange={handleFieldRangeChange}
            onAfterChange={handleFieldRangeChange}
          />
        </Field>
      )}
    </Stack>
  );
}

const MicrophoneSettingsForm = (props: {
  settings: MicrophoneSettings;
  onChange: (settings: MicrophoneSettings) => void;
}) => {
  const { onChange, settings } = props;
  const [fftSize, setFftSize] = useState(settings.fftSize);
  const handleFftSizeChange = useCallback(
    (fftSize: number) => {
      onChange({ ...settings, fftSize });
    },
    [onChange, settings]
  );

  const handleFrequencyRangeChange = useCallback(
    (value?: number[]) => {
      // Fallback to default value if value is not provided
      if (!value) {
        value = [20, 20000];
      }
      onChange({ ...settings, minFrequency: value[0], maxFrequency: value[1] });
    },
    [onChange, settings]
  );

  return (
    <Stack direction="column" gap={1}>
      <Field label="FFT Size">
        <Input
          type="number"
          value={fftSize?.toString() || ''}
          onChange={(event) => setFftSize(parseInt((event.target as HTMLInputElement).value, 10))}
          onBlur={() => handleFftSizeChange(fftSize || 128)}
        />
      </Field>
      <Field label="Frequency range">
        <RangeSlider
          min={0}
          max={20000}
          value={[settings.minFrequency || 20, settings.maxFrequency || 20000]}
          //onChange={handleFrequencyRangeChange}
          onAfterChange={handleFrequencyRangeChange}
        />
      </Field>
    </Stack>
  );
};
