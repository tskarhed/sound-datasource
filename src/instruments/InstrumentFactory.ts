import { Instrument } from './Instrument';
import { PianoInstrument } from './PianoInstrument';
import { DrumInstrument } from './DrumInstrument';
import { SynthPianoInstrument } from './SynthPianoInstrument';
import { ResourceManager } from '../managers/ResourceManager';
import { MidiInstrument } from '../types';

/**
 * Factory for creating and managing instrument instances
 */
export class InstrumentFactory {
  private instruments: Map<MidiInstrument, Instrument> = new Map();
  private resourceManager: ResourceManager;

  constructor(resourceManager: ResourceManager) {
    this.resourceManager = resourceManager;
  }

  /**
   * Get or create an instrument for the specified mode
   */
  async getInstrument(mode: MidiInstrument): Promise<Instrument> {
    if (!this.instruments.has(mode)) {
      const instrument = this.createInstrument(mode);
      await instrument.initialize();
      this.instruments.set(mode, instrument);
    }

    return this.instruments.get(mode)!;
  }

  /**
   * Create a new instrument instance for the specified mode
   */
  private createInstrument(mode: MidiInstrument): Instrument {
    switch (mode) {
      case MidiInstrument.Piano:
        return new PianoInstrument(this.resourceManager);
      case MidiInstrument.Drum:
        return new DrumInstrument(this.resourceManager);
      case MidiInstrument.SynthPiano:
        return new SynthPianoInstrument(this.resourceManager);
      default:
        throw new Error(`Unknown instrument mode: ${mode}`);
    }
  }

  /**
   * Get all available instrument modes
   */
  getAvailableModes(): MidiInstrument[] {
    return [MidiInstrument.Piano, MidiInstrument.Drum, MidiInstrument.SynthPiano];
  }

  /**
   * Check if an instrument is initialized for the specified mode
   */
  isInstrumentInitialized(mode: MidiInstrument): boolean {
    const instrument = this.instruments.get(mode);
    return instrument ? instrument.isInitialized() : false;
  }

  /**
   * Get settings for a specific instrument
   */
  getInstrumentSettings(mode: MidiInstrument): Record<string, any> {
    const instrument = this.instruments.get(mode);
    return instrument ? instrument.getSettings() : {};
  }

  /**
   * Update settings for a specific instrument
   */
  updateInstrumentSettings(mode: MidiInstrument, settings: Record<string, any>): void {
    const instrument = this.instruments.get(mode);
    if (instrument) {
      instrument.updateSettings(settings);
    }
  }

  /**
   * Dispose of all instruments
   */
  dispose(): void {
    for (const instrument of this.instruments.values()) {
      instrument.dispose();
    }
    this.instruments.clear();
  }

  /**
   * Dispose of a specific instrument
   */
  disposeInstrument(mode: MidiInstrument): void {
    const instrument = this.instruments.get(mode);
    if (instrument) {
      instrument.dispose();
      this.instruments.delete(mode);
    }
  }
}
