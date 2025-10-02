import React, { useCallback } from 'react';
import { Field, Combobox, ComboboxOption, RangeSlider } from '@grafana/ui';
import { MyQuery, SynthWaveform, FilterType } from '../types';
import { midiNoteToNoteName } from '../utils/constants';

interface SynthPianoEditorProps {
  query: MyQuery;
  onChange: (query: MyQuery) => void;
  onRunQuery: () => void;
  midiInputs: MIDIInput[];
}

export const SynthPianoEditor: React.FC<SynthPianoEditorProps> = ({ query, onChange, onRunQuery, midiInputs }) => {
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

  const handleWaveformChange = useCallback(
    (value: ComboboxOption) => {
      const newSettings = {
        ...query.synthPianoSettings,
        waveform: value.value as SynthWaveform,
      };
      onChange({ ...query, synthPianoSettings: newSettings });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const handleFilterTypeChange = useCallback(
    (value: ComboboxOption) => {
      const newSettings = {
        ...query.synthPianoSettings,
        filterType: value.value as FilterType,
      };
      onChange({ ...query, synthPianoSettings: newSettings });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const handleAttackChange = useCallback(
    (value?: number[]) => {
      if (!value) {
        return;
      }
      const newSettings = {
        ...query.synthPianoSettings,
        attack: value[0],
      };
      onChange({ ...query, synthPianoSettings: newSettings });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const handleDecayChange = useCallback(
    (value?: number[]) => {
      if (!value) {
        return;
      }
      const newSettings = {
        ...query.synthPianoSettings,
        decay: value[0],
      };
      onChange({ ...query, synthPianoSettings: newSettings });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const handleSustainChange = useCallback(
    (value?: number[]) => {
      if (!value) {
        return;
      }
      const newSettings = {
        ...query.synthPianoSettings,
        sustain: value[0],
      };
      onChange({ ...query, synthPianoSettings: newSettings });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const handleReleaseChange = useCallback(
    (value?: number[]) => {
      if (!value) {
        return;
      }
      const newSettings = {
        ...query.synthPianoSettings,
        release: value[0],
      };
      onChange({ ...query, synthPianoSettings: newSettings });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const handleFilterCutoffChange = useCallback(
    (value?: number[]) => {
      if (!value) {
        return;
      }
      const newSettings = {
        ...query.synthPianoSettings,
        filterCutoff: value[0],
      };
      onChange({ ...query, synthPianoSettings: newSettings });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const handleFilterResonanceChange = useCallback(
    (value?: number[]) => {
      if (!value) {
        return;
      }
      const newSettings = {
        ...query.synthPianoSettings,
        filterResonance: value[0],
      };
      onChange({ ...query, synthPianoSettings: newSettings });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const waveformOptions = [
    { value: SynthWaveform.Sine, label: 'Sine' },
    { value: SynthWaveform.Square, label: 'Square' },
    { value: SynthWaveform.Sawtooth, label: 'Sawtooth' },
    { value: SynthWaveform.Triangle, label: 'Triangle' },
  ];

  const filterTypeOptions = [
    { value: FilterType.Lowpass, label: 'Lowpass' },
    { value: FilterType.Highpass, label: 'Highpass' },
    { value: FilterType.Bandpass, label: 'Bandpass' },
    { value: FilterType.Notch, label: 'Notch' },
  ];

  const currentSettings = query.synthPianoSettings || {};

  return (
    <div className="synth-piano-editor">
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

      <Field label="Waveform">
        <Combobox
          placeholder="Select Waveform"
          options={waveformOptions}
          onChange={handleWaveformChange}
          value={currentSettings.waveform || SynthWaveform.Sine}
        />
      </Field>

      <Field label="Attack (seconds)">
        <RangeSlider
          min={0}
          max={2}
          step={0.01}
          value={[currentSettings.attack || 0.1]}
          onAfterChange={handleAttackChange}
        />
      </Field>

      <Field label="Decay (seconds)">
        <RangeSlider
          min={0}
          max={2}
          step={0.01}
          value={[currentSettings.decay || 0.2]}
          onAfterChange={handleDecayChange}
        />
      </Field>

      <Field label="Sustain (0-1)">
        <RangeSlider
          min={0}
          max={1}
          step={0.01}
          value={[currentSettings.sustain || 0.7]}
          onAfterChange={handleSustainChange}
        />
      </Field>

      <Field label="Release (seconds)">
        <RangeSlider
          min={0}
          max={5}
          step={0.01}
          value={[currentSettings.release || 1.0]}
          onAfterChange={handleReleaseChange}
        />
      </Field>

      <Field label="Filter Type">
        <Combobox
          placeholder="Select Filter Type"
          options={filterTypeOptions}
          onChange={handleFilterTypeChange}
          value={currentSettings.filterType || FilterType.Lowpass}
        />
      </Field>

      <Field label="Filter Cutoff (Hz)">
        <RangeSlider
          min={20}
          max={20000}
          step={1}
          value={[currentSettings.filterCutoff || 1000]}
          onAfterChange={handleFilterCutoffChange}
        />
      </Field>

      <Field label="Filter Resonance (Q)">
        <RangeSlider
          min={0.1}
          max={30}
          step={0.1}
          value={[currentSettings.filterResonance || 1]}
          onAfterChange={handleFilterResonanceChange}
        />
      </Field>
    </div>
  );
};
