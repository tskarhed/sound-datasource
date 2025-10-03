import React from 'react';
import { InlineField, RadioButtonGroup } from '@grafana/ui';
import { DataSourcePluginOptionsEditorProps } from '@grafana/data';
import { MyDataSourceOptions, InputMode } from '../types';

interface Props extends DataSourcePluginOptionsEditorProps<MyDataSourceOptions> {}

export function ConfigEditor(props: Props) {
  const { onOptionsChange, options } = props;
  const { jsonData } = options;

  const onInputModeChange = (value: InputMode) => {
    onOptionsChange({
      ...options,
      jsonData: {
        ...jsonData,
        inputMode: value,
      },
    });
  };

  const inputModeOptions = [
    { label: 'MIDI', value: InputMode.MIDI },
    { label: 'Microphone', value: InputMode.Microphone },
  ];

  return (
    <>
      <InlineField label="Input Mode" labelWidth={14} interactive tooltip={'Choose between MIDI or Microphone input'}>
        <RadioButtonGroup
          options={inputModeOptions}
          value={jsonData.inputMode || InputMode.MIDI}
          onChange={onInputModeChange}
        />
      </InlineField>
    </>
  );
}
