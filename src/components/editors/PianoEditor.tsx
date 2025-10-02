import React, { useCallback } from 'react';
import { Field, RangeSlider } from '@grafana/ui';
import { InstrumentEditorProps } from '../../instruments/Instrument';

export function PianoEditor({ query, onChange, onRunQuery }: PianoEditorProps) {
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
      <Field label="Attack" description="Attack time in seconds">
        <RangeSlider
          min={0}
          max={2}
          step={0.01}
          value={currentSettings.attack || 0.1}
          onChange={(value) => updateInstrumentSettings('attack', value)}
        />
      </Field>

      <Field label="Release" description="Release time in seconds">
        <RangeSlider
          min={0}
          max={5}
          step={0.01}
          value={currentSettings.release || 2.0}
          onChange={(value) => updateInstrumentSettings('release', value)}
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
    </>
  );
}
