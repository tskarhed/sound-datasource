import { DataSourceJsonData } from '@grafana/data';
import { DataQuery } from '@grafana/schema';

// TODO: Check why DEFAULT_QUERY is not working, so we can remove the ?
export interface MyQuery extends DataQuery {
  // MIDI input name
  midiInput?: string;
  midiChannel?: number;
  midiNote?: number;
  drumMode?: boolean; // Toggle between piano and drum sounds

  inputMode?: InputMode;
  // Needs typing to be [number, number], but it is not compatible with RangeSlider
  fieldRange?: number[];

  microphoneSettings?: MicrophoneSettings;
}

export interface MicrophoneSettings {
  fftSize?: number;
  minFrequency?: number;
  maxFrequency?: number;
  numBins?: number;
}

export enum InputMode {
  Piano = 'piano',
  Drum = 'drum',
  Microphone = 'microphone',
}

export const DEFAULT_QUERY: Partial<MyQuery> = {
  midiChannel: 0,
  inputMode: InputMode.Piano,
  fieldRange: [21, 108],
  microphoneSettings: {
    fftSize: 128,
    minFrequency: 100,
    maxFrequency: 8000,
    numBins: 128,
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
}

/**
 * Value that is used in the backend, but never sent over HTTP to the frontend
 */
export interface MySecureJsonData {
  apiKey?: string;
}
