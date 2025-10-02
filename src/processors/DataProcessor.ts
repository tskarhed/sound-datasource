import { CircularDataFrame, FieldType } from '@grafana/data';
import { MidiInstrument, MyQuery } from '../types';
import {
  MIDI_CONSTANTS,
  FREQUENCY_RANGES,
  AUDIO_CONSTANTS,
  DRUM_MAPPING,
  DRUM_ORDER,
  NOTE_NAMES,
} from '../utils/constants';

interface PolyphonicDataFields {
  time: number;
  [key: string]: number | null;
}

/**
 * Handles data frame processing and field management
 * Separates data processing logic from the main DataSource class
 */
export class DataProcessor {
  /**
   * Create a data frame for MIDI input with appropriate fields
   */
  createMidiDataFrame(target: MyQuery): CircularDataFrame {
    const dataFrame = new CircularDataFrame({
      capacity: AUDIO_CONSTANTS.DEFAULT_CAPACITY,
    });

    dataFrame.name = target.midiInput || 'MIDI Input';
    dataFrame.addField({ name: 'time', type: FieldType.time, config: {} });

    if (target.midiInstrument === MidiInstrument.Drum) {
      // Add drum fields in consistent order
      for (const instrumentName of DRUM_ORDER) {
        dataFrame.addField({ name: instrumentName, type: FieldType.number });
      }
    } else {
      // Add piano fields based on field range
      const startIndex = target.fieldRange?.[0] || MIDI_CONSTANTS.MIDI_FIELDS_START_INDEX;
      const endIndex = target.fieldRange?.[1] || MIDI_CONSTANTS.MIDI_FIELDS_END_INDEX;

      for (let i = endIndex; i >= startIndex; i--) {
        dataFrame.addField({
          name: this.midiNoteToNoteName(i),
          type: FieldType.number,
        });
      }
    }

    return dataFrame;
  }

  /**
   * Create a data frame for microphone input
   */
  createMicrophoneDataFrame(): CircularDataFrame {
    const dataFrame = new CircularDataFrame({
      capacity: AUDIO_CONSTANTS.DEFAULT_CAPACITY,
    });

    dataFrame.name = 'Microphone Input';
    dataFrame.addField({ name: 'time', type: FieldType.time, config: {} });

    return dataFrame;
  }

  /**
   * Add polyphonic fields to a data frame based on MIDI message
   */
  addPolyphonicFields(
    dataFrame: CircularDataFrame<PolyphonicDataFields>,
    midiMessage: MIDIMessageEvent,
    target?: MyQuery
  ): void {
    if (!midiMessage.data) {
      dataFrame.add({ time: Date.now() });
      return;
    }

    const [status, note, velocity] = midiMessage.data;
    const messageType = status & 0xf0;

    if (target?.midiInstrument === MidiInstrument.Drum) {
      this.addDrumField(dataFrame, note, velocity, messageType);
    } else {
      this.addPianoField(dataFrame, note, velocity, messageType);
    }
  }

  /**
   * Add drum field data
   */
  private addDrumField(
    dataFrame: CircularDataFrame<PolyphonicDataFields>,
    note: number,
    velocity: number,
    messageType: number
  ): void {
    let drumNote = note;

    // Map piano note to drum if needed
    if (!this.isDrumNoteMapped(note)) {
      drumNote = this.mapPianoToDrum(note);
    }

    const instrumentName = this.getDrumInstrumentName(drumNote);
    if (instrumentName) {
      const value = messageType === MIDI_CONSTANTS.NOTE_OFF || velocity === 0 ? null : velocity;
      dataFrame.add({ time: Date.now(), [instrumentName]: value });
    } else {
      // Add empty row for unmapped notes
      dataFrame.add({ time: Date.now() });
    }
  }

  /**
   * Add piano field data
   */
  private addPianoField(
    dataFrame: CircularDataFrame<PolyphonicDataFields>,
    note: number,
    velocity: number,
    messageType: number
  ): void {
    const noteName = this.midiNoteToNoteName(note);
    const value = messageType === MIDI_CONSTANTS.NOTE_OFF || velocity === 0 ? null : velocity;
    dataFrame.add({ time: Date.now(), [noteName]: value });
  }

  /**
   * Add linear frequency bins to microphone data frame
   */
  addLinearFrequencyBins(
    dataFrame: CircularDataFrame,
    fft: any, // Tone.FFT
    fftValues: Float32Array,
    row: Record<string, number>,
    minFrequency: number = FREQUENCY_RANGES.MIN_DEFAULT,
    maxFrequency: number = FREQUENCY_RANGES.MAX_DEFAULT
  ): void {
    for (let i = 0; i < fftValues.length; i++) {
      const frequency = fft.getFrequencyOfIndex(i);
      if (frequency < minFrequency || frequency > maxFrequency) {
        continue;
      }

      const fieldName = `${Math.round(frequency)}Hz`;

      // Add field if it doesn't exist
      if (!dataFrame.fields.find((field) => field.name === fieldName)) {
        dataFrame.addField({ name: fieldName, type: FieldType.number });
      }

      // Handle -Infinity values
      const dbValue = fftValues[i];
      row[fieldName] = dbValue === -Infinity ? AUDIO_CONSTANTS.MIN_DB_VALUE : dbValue;
    }
  }

  /**
   * Convert MIDI note number to note name with octave
   */
  private midiNoteToNoteName(midiNote: number): string {
    const octave = Math.floor(midiNote / 12) - 1; // MIDI note 60 = C4
    const noteIndex = midiNote % 12;
    return NOTE_NAMES[noteIndex] + octave;
  }

  /**
   * Map piano keys to drum sounds using musical pattern-based approach
   */
  private mapPianoToDrum(pianoNote: number): number {
    const noteInOctave = pianoNote % 12;

    switch (noteInOctave) {
      case 0: // C
      case 1: // C#
        return 36; // Kick

      case 2: // D
      case 3: // D#
        return 38; // Snare

      case 4: // E
      case 5: // F
        return 42; // Hi Hat

      case 6: // F#
      case 7: // G
        return 45; // Tom

      case 8: // G#
        return 41; // Floor Tom

      case 9: // A
        return 51; // Ride

      case 10: // A#
      case 11: // B
        return 49; // Crash

      default:
        return 42; // Default to Hi Hat
    }
  }

  /**
   * Get the instrument name for a drum MIDI note
   */
  private getDrumInstrumentName(midiNote: number): string | null {
    return DRUM_MAPPING[midiNote] || null;
  }

  /**
   * Check if a MIDI note is mapped to a drum instrument
   */
  private isDrumNoteMapped(midiNote: number): boolean {
    return midiNote in DRUM_MAPPING;
  }
}
