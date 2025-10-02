import { useCallback } from 'react';
import { ComboboxOption } from '@grafana/ui';
import { MyQuery } from '../../types';
import { midiNoteToNoteName } from '../../utils/constants';

interface UsePianoEditorProps {
  query: MyQuery;
  onChange: (query: MyQuery) => void;
  onRunQuery: () => void;
}

/**
 * Shared hooks for piano editor components
 */
export function usePianoEditor({ query, onChange, onRunQuery }: UsePianoEditorProps) {
  /**
   * Handle MIDI input selection change
   */
  const onMidiInputChange = useCallback(
    (value: ComboboxOption) => {
      onChange({ ...query, midiInput: value.value });
      onRunQuery();
    },
    [query, onChange, onRunQuery]
  );

  /**
   * Handle field range change with validation
   */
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

  /**
   * Get field range description with note names
   */
  const getFieldRangeDescription = useCallback(() => {
    return `${midiNoteToNoteName(query.fieldRange?.[0] || 21)} to ${midiNoteToNoteName(query.fieldRange?.[1] || 108)}`;
  }, [query.fieldRange]);

  /**
   * Get MIDI input options from available inputs
   */
  const getMidiInputOptions = useCallback((midiInputs: MIDIInput[]) => {
    return midiInputs.map((input) => ({ value: input.name || input.id }));
  }, []);

  return {
    onMidiInputChange,
    handleFieldRangeChange,
    getFieldRangeDescription,
    getMidiInputOptions,
  };
}
