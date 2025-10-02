import { MyQuery } from '../types';
import { CircularDataFrame } from '@grafana/data';
import { ComponentType } from 'react';

/**
 * Base interface for all instruments
 */
export interface Instrument {
  EditorComponent: ComponentType<InstrumentEditorProps>;

  /**
   * Process MIDI message, handle audio playback, and publish data to the stream
   */
  processMidiMessageAndPublish(event: MIDIMessageEvent, dataFrame: CircularDataFrame, target?: MyQuery): Promise<void>;

  /**
   * Create a data frame with appropriate fields for this instrument
   */
  createDataFrame(target: MyQuery): CircularDataFrame;

  /**
   * Initialize the instrument
   */
  initialize(): Promise<void>;

  /**
   * Clean up resources
   */
  dispose(): void;

  /**
   * Check if the instrument is initialized
   */
  isInitialized(): boolean;

  /**
   * Get instrument-specific settings
   */
  getSettings(): Record<string, any>;

  /**
   * Update instrument settings
   */
  updateSettings(settings: Record<string, any>): void;
}

/**
 * Props interface for instrument editor components
 */
export interface InstrumentEditorProps {
  query: MyQuery;
  onChange: (query: MyQuery) => void;
  onRunQuery: () => void;
}

/**
 * Base class for all instruments
 */
export abstract class BaseInstrument implements Instrument {
  EditorComponent: ComponentType<InstrumentEditorProps> = () => null;

  protected initialized = false;
  protected settings: Record<string, any> = {};

  abstract processMidiMessageAndPublish(
    event: MIDIMessageEvent,
    dataFrame: CircularDataFrame,
    target?: MyQuery
  ): Promise<void>;
  abstract createDataFrame(target: MyQuery): CircularDataFrame;
  abstract initialize(): Promise<void>;
  abstract dispose(): void;

  isInitialized(): boolean {
    return this.initialized;
  }

  getSettings(): Record<string, any> {
    return { ...this.settings };
  }

  updateSettings(settings: Record<string, any>): void {
    this.settings = { ...this.settings, ...settings };
  }

  /**
   * Ensure audio context is initialized
   */
  protected async ensureAudioInitialized(): Promise<void> {
    const Tone = await import('tone');
    if (Tone.getContext().state !== 'running') {
      await Tone.start();
    }
  }
}
