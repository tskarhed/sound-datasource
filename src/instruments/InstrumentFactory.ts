import { Instrument } from './Instrument';
import { PianoInstrument } from './PianoInstrument';
import { DrumInstrument } from './DrumInstrument';
import { SynthPianoInstrument } from './SynthPianoInstrument';
import { ResourceManager } from '../managers/ResourceManager';
import { MidiInstrument, MyQuery } from '../types';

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
   * Get the appropriate instrument for a target query
   */
  getInstrumentForTarget(target: MyQuery): Instrument {
    const mode = target.midiInstrument || MidiInstrument.Piano;

    // Return existing instrument if available, otherwise create a new one
    if (this.instruments.has(mode)) {
      return this.instruments.get(mode)!;
    }

    // Create and initialize instrument synchronously for immediate use
    const instrument = this.createInstrument(mode);
    // Note: We don't await initialization here as it's async
    // The instrument will be initialized when first used
    this.instruments.set(mode, instrument);
    return instrument;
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
   * Dispose of all instruments
   */
  dispose(): void {
    for (const instrument of this.instruments.values()) {
      instrument.dispose();
    }
    this.instruments.clear();
  }
}
