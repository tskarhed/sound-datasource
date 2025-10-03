import React, { useEffect, useState, useCallback } from 'react';
import { Field, Stack, RadioButtonGroup, Input, RangeSlider } from '@grafana/ui';
import { QueryEditorProps } from '@grafana/data';
import { DataSource } from '../datasource';
import { DEFAULT_QUERY, InputMode, MidiInstrument, MicrophoneSettings, MyDataSourceOptions, MyQuery } from '../types';

type Props = QueryEditorProps<DataSource, MyQuery, MyDataSourceOptions>;

export function QueryEditor({ query: initialQuery, onChange, onRunQuery, datasource }: Props) {
  const [midiInstrument, setMidiInstrument] = useState<MidiInstrument>(MidiInstrument.Piano);
  const [midiInputs, setMidiInputs] = useState<MIDIInput[]>([]);

  const query = initialQuery ?? DEFAULT_QUERY;

  // Get input mode from datasource configuration
  const inputMode = datasource.getInputMode();

  // Sync local state with query changes
  useEffect(() => {
    if (query.midiInstrument && query.midiInstrument !== midiInstrument) {
      setMidiInstrument(query.midiInstrument);
    }
  }, [query.midiInstrument, midiInstrument]);

  // Request MIDI access and fetch MIDI inputs
  const fetchMidiInputs = useCallback(async () => {
    try {
      if ('requestMIDIAccess' in navigator) {
        const access = await navigator.requestMIDIAccess();
        const inputs = Array.from(access.inputs.values());
        setMidiInputs(inputs);
      }
    } catch (error) {
      console.error('Failed to access MIDI inputs:', error);
    }
  }, []);

  useEffect(() => {
    console.log('Initializing microphone');

    if (inputMode === InputMode.Microphone) {
      // console.log('Initializing microphone');
      // const mic = new UserMedia();
      // mic.open();
    }

    // Fetch MIDI inputs for MIDI mode
    if (inputMode === InputMode.MIDI) {
      fetchMidiInputs();
    }
  }, [inputMode, fetchMidiInputs]);

  const onMidiInstrumentChange = useCallback(
    (value: MidiInstrument) => {
      onChange({ ...query, midiInstrument: value });
      setMidiInstrument(value);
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

  const InstrumentEditor = datasource.getInstrumentForTarget(query).EditorComponent;

  console.log('InstrumentEditor', InstrumentEditor);

  if (query === undefined) {
    return <p>Query is undefined</p>;
  }

  return (
    <Stack gap={1} direction="column" width={50}>
      {inputMode === InputMode.Microphone && (
        <MicrophoneSettingsForm
          settings={query.microphoneSettings ?? { fftSize: 128, minFrequency: 100, maxFrequency: 8000 }}
          onChange={handleMicrophoneSettingsChange}
        />
      )}
      {inputMode === InputMode.MIDI && (
        <>
          <Field label="MIDI Instrument">
            <RadioButtonGroup
              options={Object.values(MidiInstrument).map((instrument) => ({ label: instrument, value: instrument }))}
              onChange={onMidiInstrumentChange}
              value={midiInstrument}
            />
          </Field>

          <InstrumentEditor query={query} onChange={onChange} onRunQuery={onRunQuery} midiInputs={midiInputs} />
        </>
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
