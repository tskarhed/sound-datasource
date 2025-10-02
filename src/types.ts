import { DataSourceJsonData } from '@grafana/data';
import { DataQuery } from '@grafana/schema';

// TODO: Check why DEFAULT_QUERY is not working, so we can remove the ?
export interface MyQuery extends DataQuery {
  // MIDI input name
  midiInput?: string;
  midiChannel?: number;
  midiNote?: number;
  midiInstrument?: MidiInstrument; // Piano or Drum for MIDI mode

  inputMode?: InputMode;
  // Needs typing to be [number, number], but it is not compatible with RangeSlider
  fieldRange?: number[];

  microphoneSettings?: MicrophoneSettings;
  instrumentSettings?: Record<string, any>; // Generic instrument settings
}

export interface MicrophoneSettings {
  fftSize?: number;
  minFrequency?: number;
  maxFrequency?: number;
  numBins?: number;
}

export enum SynthWaveform {
  Sine = 'sine',
  Square = 'square',
  Sawtooth = 'sawtooth',
  Triangle = 'triangle',
}

export enum FilterType {
  Lowpass = 'lowpass',
  Highpass = 'highpass',
  Bandpass = 'bandpass',
  Notch = 'notch',
}

export enum InputMode {
  MIDI = 'midi',
  Microphone = 'microphone',
}

export enum MidiInstrument {
  Piano = 'piano',
  Drum = 'drum',
  SynthPiano = 'synthPiano',
}

export const DEFAULT_QUERY: Partial<MyQuery> = {
  midiChannel: 0,
  inputMode: InputMode.MIDI,
  midiInstrument: MidiInstrument.Piano,
  fieldRange: [21, 108],
  microphoneSettings: {
    fftSize: 128,
    minFrequency: 100,
    maxFrequency: 8000,
    numBins: 128,
  },
  instrumentSettings: {
    // Default settings that work for all instruments
    attack: 0.1,
    release: 1.0,
  },
};

export interface MidiEvent {
  timestamp: number;
  type: 'noteOn' | 'noteOff' | 'controlChange' | 'pitchBend';
  channel: number;
  note?: number;
  velocity?: number;
  controller?: number;
  value?: number;
}

/**
 * These are options configured for each DataSource instance
 */
export interface MyDataSourceOptions extends DataSourceJsonData {
  path?: string;
  midiInput?: string;
  inputMode?: InputMode;
}

/**
 * Value that is used in the backend, but never sent over HTTP to the frontend
 */
export interface MySecureJsonData {
  apiKey?: string;
}
