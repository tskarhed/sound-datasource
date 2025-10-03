import React, { useMemo } from 'react';
import { Field, Combobox, ComboboxOption } from '@grafana/ui';
import { getTemplateSrv, TemplateSrv } from '@grafana/runtime';

interface MidiInputFieldProps {
  midiInputs: MIDIInput[];
  value?: string;
  onChange: (value: ComboboxOption) => void;
  templateSrv?: TemplateSrv;
}

/**
 * Shared MIDI input field component with template variable support
 */
export const MidiInputField: React.FC<MidiInputFieldProps> = ({ midiInputs, value, onChange, templateSrv }) => {
  // Handle selection change
  const handleChange = (option: ComboboxOption) => {
    onChange(option);
  };

  // Create options with conditional grouping
  const allOptions: ComboboxOption[] = useMemo(() => {
    const options: ComboboxOption[] = [];

    // Check if we have template variables
    const templateSrvInstance = templateSrv || getTemplateSrv();
    const variables = templateSrvInstance.getVariables();
    const templateVariables = variables.filter((variable: any) => variable.type === 'query');
    const hasTemplateVariables = templateVariables.length > 0;

    // Add MIDI input options
    midiInputs.forEach((input) => {
      options.push({
        label: input.name || input.id,
        value: input.name || input.id,
        ...(hasTemplateVariables && { group: 'MIDI Inputs' }),
      });
    });

    // Add template variable options if they exist
    if (hasTemplateVariables) {
      templateVariables.forEach((variable: any) => {
        options.push({
          label: `$${variable.name}`,
          value: `$${variable.name}`,
          description: variable.description || templateSrvInstance.replace(`$${variable.name}`),
          group: 'Dashboard Variables',
        });
      });
    }

    return options;
  }, [midiInputs, templateSrv]);

  return (
    <Field label="MIDI Input" description="Select the MIDI input device or template variable">
      <Combobox placeholder="Select MIDI Input" options={allOptions} onChange={handleChange} value={value} />
    </Field>
  );
};
