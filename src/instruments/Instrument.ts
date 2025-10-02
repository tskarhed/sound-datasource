import { MyQuery } from '../types';

/**
 * Base interface for all instruments
 */
export interface Instrument {
  /**
   * Handle a MIDI message for this instrument
   */
  handleMidiMessage(event: MIDIMessageEvent, target?: MyQuery): Promise<void>;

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
 * Base class for all instruments
 */
export abstract class BaseInstrument implements Instrument {
  protected initialized = false;
  protected settings: Record<string, any> = {};

  abstract handleMidiMessage(event: MIDIMessageEvent, target?: MyQuery): Promise<void>;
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
}
