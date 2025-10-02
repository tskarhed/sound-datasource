import * as Tone from 'tone';
import { BaseInstrument } from './Instrument';
import { MyQuery } from '../types';
import { MIDI_CONSTANTS, DRUM_SAMPLE_URLS, SAMPLE_BASE_URLS, NOTE_NAMES } from '../utils/constants';
import { ResourceManager } from '../managers/ResourceManager';

/**
 * Drum instrument with its own MIDI handling and settings
 */
export class DrumInstrument extends BaseInstrument {
  private drumkit: Tone.Sampler | null = null;
  private resourceManager: ResourceManager;

  constructor(resourceManager: ResourceManager) {
    super();
    this.resourceManager = resourceManager;
    this.settings = {
      attack: 0,
      release: 1.5,
      duration: '2n', // Note duration for triggerAttackRelease
    };
  }

  async initialize(): Promise<void> {
    try {
      console.log('Initializing drum instrument...');

      // Dispose any existing drumkit instance
      if (this.drumkit && !this.drumkit.disposed) {
        this.drumkit.dispose();
      }

      this.drumkit = new Tone.Sampler({
        urls: DRUM_SAMPLE_URLS,
        attack: this.settings.attack,
        release: this.settings.release,
        baseUrl: SAMPLE_BASE_URLS.DRUMS,
        onload: () => {
          console.log('Drumkit sampler loaded successfully');
        },
        onerror: (error) => {
          console.warn('Drumkit sampler load error:', error);
        },
      }).toDestination();

      this.resourceManager.registerAudioObject(this.drumkit);

      // Wait for samples to load
      await Tone.loaded();
      this.initialized = true;
      console.log('Drum instrument initialized successfully');
    } catch (error) {
      console.error('Failed to initialize drum instrument:', error);
      throw error;
    }
  }

  async handleMidiMessage(event: MIDIMessageEvent, target?: MyQuery): Promise<void> {
    if (!event.data || event.data.length < 3) {
      return;
    }

    // Apply settings from query if provided
    if (target?.drumSettings) {
      this.updateSettings(target.drumSettings);
    }

    const [status, note, velocity] = event.data;
    const messageType = status & 0xf0;

    if (messageType === MIDI_CONSTANTS.NOTE_ON || messageType === MIDI_CONSTANTS.NOTE_OFF) {
      const isNoteOn = messageType === MIDI_CONSTANTS.NOTE_ON && velocity > 0;

      if (isNoteOn && velocity > 0) {
        await this.playDrumSound(note, velocity);
      }
    }
  }

  private async playDrumSound(midiNote: number, velocity: number): Promise<void> {
    console.log(`🥁 DRUM PLAY: MIDI note ${midiNote}, velocity ${velocity}`);

    if (!this.drumkit || velocity === 0) {
      console.warn(`🥁 DRUM BLOCKED: drumkit=${!!this.drumkit}, velocity=${velocity}`);
      return;
    }

    await this.ensureAudioInitialized();

    const noteName = this.midiNoteToNoteName(midiNote);
    const normalizedVelocity = velocity / MIDI_CONSTANTS.MAX_VELOCITY;

    console.log(`🥁 DRUM TRIGGER: ${noteName} (MIDI ${midiNote}) with velocity ${normalizedVelocity}`);

    try {
      await Tone.loaded();
      this.drumkit.triggerAttackRelease(noteName, this.settings.duration, undefined, normalizedVelocity);
      console.log(`🥁 DRUM SUCCESS: Played ${noteName}`);
    } catch (error) {
      console.warn(`🥁 DRUM FAILED: ${noteName} - ${error}`);
      // Fallback to kick drum
      try {
        this.drumkit.triggerAttackRelease('C1', this.settings.duration, undefined, normalizedVelocity);
        console.log(`🥁 DRUM FALLBACK: Used C1 kick instead`);
      } catch (fallbackError) {
        console.warn(`🥁 DRUM FALLBACK FAILED:`, fallbackError);
      }
    }
  }

  private async ensureAudioInitialized(): Promise<void> {
    if (Tone.getContext().state !== 'running') {
      await Tone.start();
    }
  }

  private midiNoteToNoteName(midiNote: number): string {
    const octave = Math.floor(midiNote / 12) - 1; // MIDI note 60 = C4
    const noteIndex = midiNote % 12;
    return NOTE_NAMES[noteIndex] + octave;
  }

  dispose(): void {
    if (this.drumkit && !this.drumkit.disposed) {
      this.drumkit.dispose();
    }
    this.drumkit = null;
    this.initialized = false;
  }

  updateSettings(settings: Record<string, any>): void {
    super.updateSettings(settings);

    // Update drumkit sampler settings if initialized
    if (this.drumkit && !this.drumkit.disposed) {
      if (settings.attack !== undefined) {
        this.drumkit.attack = settings.attack;
      }
      if (settings.release !== undefined) {
        this.drumkit.release = settings.release;
      }
    }
  }
}
