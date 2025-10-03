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

  /**
   * Convert MIDI note number to note name (if supported)
   */
  midiNoteToNoteName?(note: number): string;
}

/**
 * Props interface for instrument editor components
 */
export interface InstrumentEditorProps {
  query: MyQuery;
  onChange: (query: MyQuery) => void;
  onRunQuery: () => void;
  midiInputs: MIDIInput[];
}

/**
 * Base class for all instruments
 */
export abstract class BaseInstrument implements Instrument {
  abstract EditorComponent: ComponentType<InstrumentEditorProps>;

  protected initialized = false;
  protected settings: Record<string, any> = {};
  private lastAudioTime = 0; // Track last audio scheduling time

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
   * Check if audio is ready to play - PURE CHECK ONLY
   */
  protected async isAudioReady(): Promise<boolean> {
    const Tone = await import('tone');
    const context = Tone.getContext();

    // Only return true if context is already running
    // DO NOT try to start it here to prevent queuing
    return context.state === 'running';
  }

  /**
   * Get a safe start time for audio scheduling to prevent overlaps
   */
  protected getSafeAudioTime(): number {
    const Tone = require('tone');
    const currentTime = Tone.now();

    // Ensure start time is always ahead of previous start time
    if (currentTime <= this.lastAudioTime) {
      this.lastAudioTime += 0.001; // Add 1ms buffer
    } else {
      this.lastAudioTime = currentTime;
    }

    return this.lastAudioTime;
  }
}
