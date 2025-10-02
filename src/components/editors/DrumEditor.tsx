import React, { useCallback } from 'react';
import { Field, RangeSlider, Select } from '@grafana/ui';
import { InstrumentEditorProps } from '../../instruments/Instrument';

export function DrumEditor({ query, onChange, onRunQuery }: DrumEditorProps) {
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
          value={currentSettings.attack || 0}
          onChange={(value) => updateInstrumentSettings('attack', value)}
        />
      </Field>

      <Field label="Release" description="Release time in seconds">
        <RangeSlider
          min={0}
          max={5}
          step={0.01}
          value={currentSettings.release || 1.5}
          onChange={(value) => updateInstrumentSettings('release', value)}
        />
      </Field>

      <Field label="Duration" description="Note duration for drum samples">
        <Select
          options={[
            { label: '16th note', value: '16n' },
            { label: '8th note', value: '8n' },
            { label: 'Quarter note', value: '4n' },
            { label: 'Half note', value: '2n' },
            { label: 'Whole note', value: '1n' },
          ]}
          value={currentSettings.duration || '2n'}
          onChange={(option) => updateInstrumentSettings('duration', option?.value)}
        />
      </Field>
    </>
  );
}
