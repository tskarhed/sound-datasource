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

// Drum Sample URLs - All available samples mapped
export const DRUM_SAMPLE_URLS = {
  // Core drum sounds (mapped in our piano-to-drum function)
  C1: 'kick.wav', // 36 - Kick
  D1: 'snare.wav', // 38 - Snare
  F1: 'floor_tom.wav', // 41 - Floor Tom
  'F#1': 'hihat_closed.wav', // 42 - Closed Hi-Hat
  A1: 'tom.wav', // 45 - Tom
  'C#2': 'crash.wav', // 49 - Crash
  'D#2': 'ride.wav', // 51 - Ride

  // Additional samples for variety
  G1: 'floor_tom.wav', // 43 - High Floor Tom
  'A#1': 'hihat_open.wav', // 46 - Open Hi-Hat
  B1: 'tom.wav', // 47 - Low-Mid Tom
  C2: 'tom.wav', // 48 - Hi-Mid Tom
  D2: 'tom.wav', // 50 - High Tom
  A2: 'ride_crash.wav', // 57 - Ride Crash (different from crash)

  // E-kit specific MIDI notes
  'D#0': 'hihat_mid.wav', // 26 - Hi Hat edge
  'G#1': 'hihat_closed.wav', // 44 - Hi Hat pedal
  G2: 'ride_crash.wav', // 55 - Ride Crash

  // Additional MIDI notes for more variety
  E1: 'click.wav', // 40 - Click/Metronome
  'G#0': 'click.wav', // 32 - Click/Metronome
  B0: 'click.wav', // 35 - Click/Metronome
  'C#1': 'click.wav', // 37 - Click/Metronome
  'E#1': 'click.wav', // 39 - Click/Metronome
  'G#2': 'click.wav', // 56 - Click/Metronome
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

// Drum order for consistent field ordering
export const DRUM_ORDER = ['Crash', 'Ride', 'Hi Hat', 'Tom', 'Floor Tom', 'Snare', 'Kick'] as const;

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
