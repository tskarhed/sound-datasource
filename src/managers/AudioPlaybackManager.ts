import { MidiInstrument, MyQuery } from '../types';
import { ResourceManager } from './ResourceManager';
import { InstrumentFactory } from '../instruments/InstrumentFactory';

/**
 * Manages audio playback using instrument classes
 * Handles initialization, playback, and cleanup of audio resources
 */
export class AudioPlaybackManager {
  private instrumentFactory: InstrumentFactory;

  constructor(resourceManager: ResourceManager) {
    this.instrumentFactory = new InstrumentFactory(resourceManager);
  }

  /**
   * Handle MIDI message for audio playback
   */
  async handleMidiMessage(event: MIDIMessageEvent, target?: MyQuery): Promise<void> {
    if (!event.data || event.data.length < 3) {
      return;
    }

    const [status, note, velocity] = event.data;
    const messageType = status & 0xf0;
    const midiInstrument = target?.midiInstrument || MidiInstrument.Piano;

    console.log(`MIDI: Note=${note}, Velocity=${velocity}, Instrument=${midiInstrument}`);

    if (messageType === 0x90 || messageType === 0x80) {
      // NOTE_ON or NOTE_OFF
      try {
        const instrument = await this.instrumentFactory.getInstrument(midiInstrument);
        await instrument.handleMidiMessage(event, target);
      } catch (error) {
        console.error('Failed to handle MIDI message:', error);
      }
    }
  }

  /**
   * Get instrument settings for a specific mode
   */
  getInstrumentSettings(mode: MidiInstrument): Record<string, any> {
    return this.instrumentFactory.getInstrumentSettings(mode);
  }

  /**
   * Update instrument settings for a specific mode
   */
  updateInstrumentSettings(mode: MidiInstrument, settings: Record<string, any>): void {
    this.instrumentFactory.updateInstrumentSettings(mode, settings);
  }

  /**
   * Get the current audio initialization status
   */
  isInitialized(): boolean {
    const modes = this.instrumentFactory.getAvailableModes();
    return modes.every((mode) => this.instrumentFactory.isInstrumentInitialized(mode));
  }

  /**
   * Get the number of loaded instruments
   */
  getLoadedObjectCount(): number {
    return this.instrumentFactory.getAvailableModes().length;
  }

  /**
   * Dispose of all resources
   */
  dispose(): void {
    this.instrumentFactory.dispose();
  }
}
