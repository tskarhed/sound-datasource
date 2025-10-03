import React, { useCallback } from 'react';
import { InstrumentEditorProps } from '../../instruments/Instrument';
import { FieldRangeField } from '../shared/FieldRangeField';

export function PianoEditor({ query, onChange, onRunQuery }: InstrumentEditorProps) {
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
    </>
  );
}
