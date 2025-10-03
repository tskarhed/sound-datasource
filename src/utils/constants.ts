/**
 * Constants for the MIDI DataSource plugin
 * Centralizes magic numbers and hardcoded values for better maintainability
 */

// MIDI Protocol Constants
export const MIDI_CONSTANTS = {
  NOTE_ON: 0x90,
  NOTE_OFF: 0x80,
  MAX_VELOCITY: 127,
  MIDI_FIELDS_START_INDEX: 21, // A0
  MIDI_FIELDS_END_INDEX: 108, // C8
} as const;

// Audio Processing Constants
export const AUDIO_CONSTANTS = {
  DEFAULT_CAPACITY: 1000,
  MICROPHONE_INTERVAL: 300, // ms
  DEFAULT_FFT_SIZE: 128,
  MIN_DB_VALUE: -200, // Handle -Infinity values
} as const;

// Frequency Range Constants
export const FREQUENCY_RANGES = {
  MIN_DEFAULT: 100,
  MAX_DEFAULT: 8000,
  MIN_ABSOLUTE: 20,
  MAX_ABSOLUTE: 20000,
} as const;

// Piano Sample URLs
export const PIANO_SAMPLE_URLS = {
  A0: 'A0.mp3',
  C1: 'C1.mp3',
  'D#1': 'Ds1.mp3',
  'F#1': 'Fs1.mp3',
  A1: 'A1.mp3',
  C2: 'C2.mp3',
  'D#2': 'Ds2.mp3',
  'F#2': 'Fs2.mp3',
  A2: 'A2.mp3',
  C3: 'C3.mp3',
  'D#3': 'Ds3.mp3',
  'F#3': 'Fs3.mp3',
  A3: 'A3.mp3',
  C4: 'C4.mp3',
  'D#4': 'Ds4.mp3',
  'F#4': 'Fs4.mp3',
  A4: 'A4.mp3',
  C5: 'C5.mp3',
  'D#5': 'Ds5.mp3',
  'F#5': 'Fs5.mp3',
  A5: 'A5.mp3',
  C6: 'C6.mp3',
  'D#6': 'Ds6.mp3',
  'F#6': 'Fs6.mp3',
  A6: 'A6.mp3',
  C7: 'C7.mp3',
  'D#7': 'Ds7.mp3',
  'F#7': 'Fs7.mp3',
  A7: 'A7.mp3',
  C8: 'C8.mp3',
} as const;

// Drum Sample URLs - All available samples mapped by note name
export const DRUM_SAMPLE_URLS = {
  // Core drum sounds mapped by note name
  C1: 'kick.wav', // Kick
  D1: 'snare.wav', // Snare
  F1: 'floor_tom.wav', // Floor Tom
  'F#1': 'hihat_closed.wav', // Hi Hat
  A1: 'tom.wav', // Tom
  'C#2': 'crash.wav', // Crash
  'D#2': 'ride.wav', // Ride
} as const;

// Base URLs for samples
export const SAMPLE_BASE_URLS = {
  PIANO: 'public/plugins/grafana-midi-datasource/static/samples/',
  DRUMS: 'public/plugins/grafana-midi-datasource/static/samples/',
} as const;

// Drum mapping for e-kit and standard GM
export const DRUM_MAPPING: Record<number, string> = {
  // E-kit drum mapping
  26: 'Hi Hat', // Hi Hat edge
  44: 'Hi Hat', // Hi Hat pedal
  46: 'Hi Hat', // Open Hi Hat
  55: 'Crash', // Crash

  // Standard GM mapping
  36: 'Kick', // C1 - Bass Drum 1
  38: 'Snare', // D1 - Acoustic Snare
  41: 'Floor Tom', // F1 - Low Floor Tom
  42: 'Hi Hat', // F#1 - Closed Hi-Hat
  43: 'Floor Tom', // G1 - High Floor Tom
  45: 'Tom', // A1 - Low Tom
  47: 'Tom', // B1 - Low-Mid Tom
  48: 'Tom', // C2 - Hi-Mid Tom
  49: 'Crash', // C#2 - Crash Cymbal 1
  50: 'Tom', // D2 - High Tom
  51: 'Ride', // D#2 - Ride Cymbal 1
  57: 'Crash', // A2 - Crash Cymbal 2
};

// Drum order for consistent field ordering - based on available samples only
export const DRUM_ORDER = [
  'Kick',
  'Snare',
  'Hi Hat Closed',
  'Hi Hat Open',
  'Tom',
  'Floor Tom',
  'Crash',
  'Ride',
  'Ride Crash',
  'Click',
] as const;

// Mapping from sample names to instrument names for consistent series naming
export const SAMPLE_TO_INSTRUMENT_MAPPING: Record<string, string> = {
  C1: 'Kick',
  D1: 'Snare',
  F1: 'Floor Tom',
  'F#1': 'Hi Hat',
  A1: 'Tom',
  'C#2': 'Crash',
  'D#2': 'Ride',
  G1: 'Floor Tom',
  'A#1': 'Hi Hat',
  B1: 'Tom',
  C2: 'Tom',
  D2: 'Tom',
  A2: 'Crash',
  'D#0': 'Hi Hat',
  'G#1': 'Hi Hat',
  G2: 'Crash',
  E1: 'Kick',
  'G#0': 'Kick',
  B0: 'Kick',
  'C#1': 'Kick',
  'E#1': 'Kick',
  'G#2': 'Kick',
} as const;

// Note names for MIDI note conversion
export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

/**
 * Convert MIDI note number to note name with octave
 * @param midiNote MIDI note number (0-127)
 * @returns Note name with octave (e.g., "C4", "F#3")
 */
export function midiNoteToNoteName(midiNote: number): string {
  const octave = Math.floor(midiNote / 12) - 1; // MIDI note 60 = C4
  const noteIndex = midiNote % 12;
  return NOTE_NAMES[noteIndex] + octave;
}

/**
 * Convert note name with octave to MIDI note number
 * @param noteName Note name with octave (e.g., "C4", "F#3")
 * @returns MIDI note number (0-127) or null if invalid
 */
export function noteNameToMidiNote(noteName: string): number | null {
  const match = noteName.match(/^([A-G]#?)(-?\d+)$/);
  if (!match) {
    return null;
  }

  const [, note, octaveStr] = match;
  const octave = parseInt(octaveStr, 10);
  const noteIndex = NOTE_NAMES.indexOf(note as any);

  if (noteIndex === -1) {
    return null;
  }

  return (octave + 1) * 12 + noteIndex;
}
