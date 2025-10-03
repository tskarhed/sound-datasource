import React, { useCallback } from 'react';
import { Field, RangeSlider, Select } from '@grafana/ui';
import { InstrumentEditorProps } from '../../instruments/Instrument';
import { FieldRangeField } from '../shared/FieldRangeField';

export function SynthPianoEditor({ query, onChange, onRunQuery }: InstrumentEditorProps) {
  const updateInstrumentSettings = useCallback(
    (key: string, value: any) => {
      const newSettings = { ...query.instrumentSettings, [key]: value };
      onChange({ ...query, instrumentSettings: newSettings });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const currentSettings = query.instrumentSettings || {};

  return (
    <>
      <FieldRangeField
        value={currentSettings.fieldRange}
        onChange={(range) => updateInstrumentSettings('fieldRange', range)}
      />

      <Field label="Waveform" description="Oscillator waveform">
        <Select
          options={[
            { label: 'Sine', value: 'sine' },
            { label: 'Square', value: 'square' },
            { label: 'Sawtooth', value: 'sawtooth' },
            { label: 'Triangle', value: 'triangle' },
          ]}
          value={currentSettings.waveform || 'sine'}
          onChange={(option) => updateInstrumentSettings('waveform', option?.value)}
        />
      </Field>

      <Field label="Attack" description="Attack time in seconds">
        <RangeSlider
          min={0}
          max={2}
          step={0.01}
          value={currentSettings.attack || 0.1}
          onChange={(value) => updateInstrumentSettings('attack', value)}
        />
      </Field>

      <Field label="Decay" description="Decay time in seconds">
        <RangeSlider
          min={0}
          max={2}
          step={0.01}
          value={currentSettings.decay || 0.2}
          onChange={(value) => updateInstrumentSettings('decay', value)}
        />
      </Field>

      <Field label="Sustain" description="Sustain level (0-1)">
        <RangeSlider
          min={0}
          max={1}
          step={0.01}
          value={currentSettings.sustain || 0.7}
          onChange={(value) => updateInstrumentSettings('sustain', value)}
        />
      </Field>

      <Field label="Release" description="Release time in seconds">
        <RangeSlider
          min={0}
          max={5}
          step={0.01}
          value={currentSettings.release || 1.0}
          onChange={(value) => updateInstrumentSettings('release', value)}
        />
      </Field>

      <Field label="Filter Cutoff" description="Filter cutoff frequency in Hz">
        <RangeSlider
          min={100}
          max={8000}
          step={10}
          value={currentSettings.filterCutoff || 1000}
          onChange={(value) => updateInstrumentSettings('filterCutoff', value)}
        />
      </Field>

      <Field label="Filter Resonance" description="Filter resonance (Q factor)">
        <RangeSlider
          min={0.1}
          max={10}
          step={0.1}
          value={currentSettings.filterResonance || 1}
          onChange={(value) => updateInstrumentSettings('filterResonance', value)}
        />
      </Field>

      <Field label="Filter Type" description="Filter type">
        <Select
          options={[
            { label: 'Lowpass', value: 'lowpass' },
            { label: 'Highpass', value: 'highpass' },
            { label: 'Bandpass', value: 'bandpass' },
            { label: 'Notch', value: 'notch' },
          ]}
          value={currentSettings.filterType || 'lowpass'}
          onChange={(option) => updateInstrumentSettings('filterType', option?.value)}
        />
      </Field>
    </>
  );
}
