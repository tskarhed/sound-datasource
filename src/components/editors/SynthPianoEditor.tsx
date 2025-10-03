import React, { useCallback, useEffect } from 'react';
import { Field, RangeSlider, Select, Combobox, ComboboxOption } from '@grafana/ui';
import { InstrumentEditorProps } from '../../instruments/Instrument';
import { FieldRangeField } from '../shared/FieldRangeField';

export function SynthPianoEditor({ query, onChange, onRunQuery, midiInputs }: InstrumentEditorProps) {
  const updateInstrumentSettings = useCallback(
    (key: string, value: any) => {
      const newSettings = { ...query.instrumentSettings, [key]: value };
      onChange({ ...query, instrumentSettings: newSettings });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  // Validation functions for ADSR parameters
  const validateADSRParam = useCallback((value: number, param: string): number => {
    // ADSR time parameters must be > 0
    const adsrTimeParams = ['attack', 'decay', 'release'];
    if (adsrTimeParams.includes(param) && value <= 0) {
      return 0.001; // Minimum valid value for Tone.js
    }
    return value;
  }, []);

  const validateSustainParam = useCallback((value: number): number => {
    // Sustain must be between 0 and 1
    if (value < 0) {
      return 0;
    }
    if (value > 1) {
      return 1;
    }
    return value;
  }, []);

  // Validate and fix invalid ADSR parameters to prevent Tone.js errors
  useEffect(() => {
    const currentSettings = query.instrumentSettings || {};
    let hasChanges = false;
    const validatedSettings = { ...currentSettings };

    // Ensure ADSR parameters are greater than 0
    const adsrParams = ['attack', 'decay', 'release'];
    adsrParams.forEach((param) => {
      const value = validatedSettings[param];
      if (typeof value === 'number' && value <= 0) {
        validatedSettings[param] = 0.001; // Minimum valid value for Tone.js
        hasChanges = true;
      }
    });

    // Ensure sustain is between 0 and 1
    if (typeof validatedSettings.sustain === 'number') {
      if (validatedSettings.sustain < 0) {
        validatedSettings.sustain = 0;
        hasChanges = true;
      } else if (validatedSettings.sustain > 1) {
        validatedSettings.sustain = 1;
        hasChanges = true;
      }
    }

    // Apply corrected settings if any changes were needed
    if (hasChanges) {
      onChange({ ...query, instrumentSettings: validatedSettings });
    }
  }, [query, onChange]);

  const currentSettings = query.instrumentSettings || {};

  const handleMidiInputChange = useCallback(
    (option: ComboboxOption) => {
      onChange({ ...query, midiInput: option?.value || '' });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  const options = midiInputs.map((input) => ({
    label: input.name || input.id,
    value: input.name || input.id,
  }));

  return (
    <>
      <Field label="MIDI Input" description="Select the MIDI input device">
        <Combobox
          placeholder="Select MIDI Input"
          options={options}
          value={query.midiInput}
          onChange={handleMidiInputChange}
        />
      </Field>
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
          min={0.001}
          max={2}
          step={0.01}
          value={currentSettings.attack || 0.1}
          onChange={(value) => {
            const numValue = Array.isArray(value) ? value[0] : value;
            updateInstrumentSettings('attack', validateADSRParam(numValue, 'attack'));
          }}
        />
      </Field>

      <Field label="Decay" description="Decay time in seconds">
        <RangeSlider
          min={0.001}
          max={2}
          step={0.01}
          value={currentSettings.decay || 0.2}
          onChange={(value) => {
            const numValue = Array.isArray(value) ? value[0] : value;
            updateInstrumentSettings('decay', validateADSRParam(numValue, 'decay'));
          }}
        />
      </Field>

      <Field label="Sustain" description="Sustain level (0-1)">
        <RangeSlider
          min={0}
          max={1}
          step={0.01}
          value={currentSettings.sustain || 0.7}
          onChange={(value) => {
            const numValue = Array.isArray(value) ? value[0] : value;
            updateInstrumentSettings('sustain', validateSustainParam(numValue));
          }}
        />
      </Field>

      <Field label="Release" description="Release time in seconds">
        <RangeSlider
          min={0.001}
          max={5}
          step={0.01}
          value={currentSettings.release || 1.0}
          onChange={(value) => {
            const numValue = Array.isArray(value) ? value[0] : value;
            updateInstrumentSettings('release', validateADSRParam(numValue, 'release'));
          }}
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
