import * as Tone from 'tone';
import { BaseInstrument } from './Instrument';
import { MyQuery } from '../types';
import { MIDI_CONSTANTS, PIANO_SAMPLE_URLS, NOTE_NAMES } from '../utils/constants';
import { ResourceManager } from '../managers/ResourceManager';

/**
 * Piano instrument with its own MIDI handling and settings
 */
export class PianoInstrument extends BaseInstrument {
  private piano: Tone.Sampler | null = null;
  private resourceManager: ResourceManager;
  private compressor: Tone.Compressor | null = null;
  private limiter: Tone.Limiter | null = null;

  constructor(resourceManager: ResourceManager) {
    super();
    this.resourceManager = resourceManager;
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

      // Create compressor to prevent clipping and reduce crackling
      this.compressor = new Tone.Compressor({
        threshold: -12, // More aggressive threshold
        ratio: 8, // Higher ratio for more compression
        attack: 0.001, // Faster attack to catch peaks
        release: 0.05, // Faster release
      });

      // Create limiter to catch any remaining peaks
      this.limiter = new Tone.Limiter(-3); // Hard limit at -3dB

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

      // Connect compressor to limiter to destination
      this.compressor.connect(this.limiter);
      this.limiter.toDestination();

      this.resourceManager.registerAudioObject(this.piano);
      this.resourceManager.registerAudioObject(this.compressor);
      this.resourceManager.registerAudioObject(this.limiter);

      // Wait for samples to load
      await Tone.loaded();
      this.initialized = true;
      console.log('Piano instrument initialized successfully');
    } catch (error) {
      console.error('Failed to initialize piano instrument:', error);
      throw error;
    }
  }

  async handleMidiMessage(event: MIDIMessageEvent, target?: MyQuery): Promise<void> {
    if (!event.data || event.data.length < 3) {
      return;
    }

    // Apply settings from query if provided
    if (target?.pianoSettings) {
      this.updateSettings(target.pianoSettings);
    }

    const [status, note, velocity] = event.data;
    const messageType = status & 0xf0;

    if (messageType === MIDI_CONSTANTS.NOTE_ON || messageType === MIDI_CONSTANTS.NOTE_OFF) {
      const isNoteOn = messageType === MIDI_CONSTANTS.NOTE_ON && velocity > 0;
      await this.playNote(note, velocity, isNoteOn);
    }
  }

  private async playNote(midiNote: number, velocity: number, isNoteOn: boolean): Promise<void> {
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
    const normalizedVelocity = velocity / MIDI_CONSTANTS.MAX_VELOCITY;

    try {
      if (isNoteOn && velocity > 0) {
        // Apply velocity scaling to reduce overall volume and prevent clipping
        const scaledVelocity = normalizedVelocity * 0.6; // More aggressive volume reduction
        this.piano.triggerAttack(noteName, undefined, scaledVelocity);
      } else {
        this.piano.triggerRelease(noteName);
      }
    } catch (error) {
      console.warn(`Failed to play piano note ${noteName}:`, error);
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
    if (this.piano && !this.piano.disposed) {
      this.piano.dispose();
    }
    if (this.compressor && !this.compressor.disposed) {
      this.compressor.dispose();
    }
    if (this.limiter && !this.limiter.disposed) {
      this.limiter.dispose();
    }
    this.piano = null;
    this.compressor = null;
    this.limiter = null;
    this.initialized = false;
  }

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
