import * as Tone from 'tone';
import { PianoBaseInstrument } from './PianoBaseInstrument';
import { PIANO_SAMPLE_URLS } from '../utils/constants';
import { ResourceManager } from '../managers/ResourceManager';
import { PianoEditor } from '../components/editors/PianoEditor';

/**
 * Piano instrument with its own MIDI handling and settings
 */
export class PianoInstrument extends PianoBaseInstrument {
  private piano: Tone.Sampler | null = null;

  constructor(resourceManager: ResourceManager) {
    super(resourceManager);
    this.settings = {
      release: 2.0,
      sustain: 0.7,
      attack: 0.1,
    };
  }

  async initialize(): Promise<void> {
    try {
      console.log('Initializing piano instrument...');

      // Dispose any existing piano instance
      if (this.piano && !this.piano.disposed) {
        this.piano.dispose();
      }

      // Use external piano samples from Tone.js
      const pianoUrls = Object.fromEntries(
        Object.entries(PIANO_SAMPLE_URLS).map(([note, filename]) => [
          note,
          `https://tonejs.github.io/audio/salamander/${filename}`,
        ])
      );

      // Setup audio chain using base class method
      const { compressor, limiter } = this.setupAudioChain();
      this.compressor = compressor;
      this.limiter = limiter;

      this.piano = new Tone.Sampler({
        urls: pianoUrls,
        release: this.settings.release,
        attack: this.settings.attack,
        onload: () => {
          console.log('Piano samples loaded successfully');
        },
        onerror: (error) => {
          console.error('Failed to load piano samples:', error);
        },
      }).connect(this.compressor);

      this.resourceManager.registerAudioObject(this.piano);

      // Wait for samples to load
      await Tone.loaded();
      this.initialized = true;
      console.log('Piano instrument initialized successfully');
    } catch (error) {
      console.error('Failed to initialize piano instrument:', error);
      throw error;
    }
  }

  protected async playNote(midiNote: number, velocity: number, isNoteOn: boolean): Promise<void> {
    if (!this.piano) {
      console.warn('Piano not initialized');
      return;
    }

    // Check if the sampler has been disposed
    if (this.piano.disposed) {
      console.warn('Piano sampler was disposed, reinitializing...');
      await this.initialize();
      if (!this.piano) {
        console.error('Failed to reinitialize piano');
        return;
      }
    }

    await this.ensureAudioInitialized();

    const noteName = this.midiNoteToNoteName(midiNote);

    try {
      if (isNoteOn && velocity > 0) {
        // Apply velocity scaling using base class method
        const scaledVelocity = this.scaleVelocity(velocity);
        this.piano.triggerAttack(noteName, undefined, scaledVelocity);
      } else {
        this.piano.triggerRelease(noteName);
      }
    } catch (error) {
      console.warn(`Failed to play piano note ${noteName}:`, error);
    }
  }

  dispose(): void {
    if (this.piano && !this.piano.disposed) {
      this.piano.dispose();
    }
    this.piano = null;

    // Use base class method for audio chain disposal
    this.disposeAudioChain();
    this.initialized = false;
  }

  static EditorComponent = PianoEditor;

  updateSettings(settings: Record<string, any>): void {
    super.updateSettings(settings);

    // Update piano sampler settings if initialized
    if (this.piano && !this.piano.disposed) {
      if (settings.release !== undefined) {
        this.piano.release = settings.release;
      }
      if (settings.attack !== undefined) {
        this.piano.attack = settings.attack;
      }
    }
  }
}
