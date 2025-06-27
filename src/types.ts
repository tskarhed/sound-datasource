import { DataSourceJsonData } from '@grafana/data';
import { DataQuery } from '@grafana/schema';

export interface MyQuery extends DataQuery {
  queryText?: string;
  constant: number;
  midiInput?: MIDIInput;
  midiChannel?: number;
  midiNote?: number;
  drumMode?: boolean; // Toggle between piano and drum sounds
}

export const DEFAULT_QUERY: Partial<MyQuery> = {
  constant: 6.5,
  midiChannel: 0,
  drumMode: false, // Default to piano mode
};

export interface DataPoint {
  Time: number;
  Value: number;
}

export interface DataSourceResponse {
  datapoints: DataPoint[];
}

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
