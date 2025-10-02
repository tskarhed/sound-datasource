import React from 'react';
import { Field, RangeSlider } from '@grafana/ui';
import { midiNoteToNoteName } from '../../utils/constants';

interface FieldRangeFieldProps {
  value?: number[];
  onChange: (value?: number[]) => void;
}

/**
 * Shared field range field component
 */
export const FieldRangeField: React.FC<FieldRangeFieldProps> = ({ value, onChange }) => {
  const currentValue = value || [21, 108];
  const description = `${midiNoteToNoteName(currentValue[0])} to ${midiNoteToNoteName(currentValue[1])}`;

  return (
    <Field label="Published field range" description={description}>
      <RangeSlider
        min={21}
        max={108}
        value={currentValue}
        onAfterChange={onChange}
        formatTooltipResult={(value) => midiNoteToNoteName(value)}
      />
    </Field>
  );
};
