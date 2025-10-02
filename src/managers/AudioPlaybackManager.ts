import * as Tone from 'tone';
import { InputMode, MyQuery } from '../types';
import { MIDI_CONSTANTS, PIANO_SAMPLE_URLS, DRUM_SAMPLE_URLS, SAMPLE_BASE_URLS, NOTE_NAMES } from '../utils/constants';
import { ResourceManager } from './ResourceManager';

/**
 * Manages audio playback for piano and drum sounds
 * Handles initialization, playback, and cleanup of audio resources
 */
export class AudioPlaybackManager {
  private piano: Tone.Sampler | null = null;
  private drumkit: Tone.Sampler | null = null;
  private isAudioInitialized = false;
  private resourceManager: ResourceManager;

  constructor(resourceManager: ResourceManager) {
    this.resourceManager = resourceManager;
    this.initializeAudio();
  }

  /**
   * Initialize audio context and samplers
   */
  private async initializeAudio(): Promise<void> {
    try {
      await this.initializePiano();
      await this.initializeDrumkit();
      console.log('Audio playback manager initialized successfully');
    } catch (error) {
      console.error('Failed to initialize audio playback manager:', error);
    }
  }

  /**
   * Initialize the piano sampler
   */
  private async initializePiano(): Promise<void> {
    try {
      console.log('Initializing piano sampler...');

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

      this.piano = new Tone.Sampler({
        urls: pianoUrls,
        release: 2.0, // Longer release for sustained notes
        onload: () => {
          console.log('Piano samples loaded successfully');
        },
        onerror: (error) => {
          console.error('Failed to load piano samples:', error);
        },
      }).toDestination();

      this.resourceManager.registerAudioObject(this.piano);
      console.log('Piano sampler initialized successfully');
    } catch (error) {
      console.error('Failed to initialize piano:', error);
      throw error;
    }
  }

  /**
   * Initialize the drumkit sampler
   */
  private async initializeDrumkit(): Promise<void> {
    try {
      this.drumkit = new Tone.Sampler({
        urls: DRUM_SAMPLE_URLS,
        attack: 0,
        release: 1.5,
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
      console.log('Drumkit samples loaded and ready');
    } catch (error) {
      console.error('Failed to initialize drumkit:', error);
      throw error;
    }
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
    const isDrumMode = target?.inputMode === InputMode.Drum;

    console.log(`MIDI: Note=${note}, Velocity=${velocity}, DrumMode=${isDrumMode}`);

    if (messageType === MIDI_CONSTANTS.NOTE_ON || messageType === MIDI_CONSTANTS.NOTE_OFF) {
      // Handle NOTE_ON with velocity=0 as NOTE_OFF (common MIDI behavior)
      const isNoteOn = messageType === MIDI_CONSTANTS.NOTE_ON && velocity > 0;

      if (isDrumMode) {
        await this.handleDrumPlayback(note, velocity, isNoteOn);
      } else {
        await this.handlePianoPlayback(note, velocity, isNoteOn);
      }
    }
  }

  /**
   * Handle drum playback
   */
  private async handleDrumPlayback(note: number, velocity: number, isNoteOn: boolean): Promise<void> {
    if (!isNoteOn || velocity === 0) {
      return;
    }

    // Check if this note is in our drum mapping
    const isDrumNote = this.isDrumNoteMapped(note);
    const drumNote = isDrumNote ? note : this.mapPianoToDrum(note);

    console.log(`🥁 INPUT: MIDI ${note} ${isDrumNote ? '(drum)' : '(piano)'} -> OUTPUT: MIDI ${drumNote}`);
    await this.playDrumSound(drumNote, velocity);
  }

  /**
   * Handle piano playback
   */
  private async handlePianoPlayback(note: number, velocity: number, isNoteOn: boolean): Promise<void> {
    await this.playMidiNote(note, velocity, isNoteOn);
  }

  /**
   * Play a MIDI note using the piano sampler
   */
  private async playMidiNote(midiNote: number, velocity: number, isNoteOn: boolean): Promise<void> {
    if (!this.piano) {
      console.warn('Piano not initialized');
      return;
    }

    // Check if the sampler has been disposed
    if (this.piano.disposed) {
      console.warn('Piano sampler was disposed, reinitializing...');
      await this.initializePiano();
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
        this.piano.triggerAttack(noteName, undefined, normalizedVelocity);
      } else {
        this.piano.triggerRelease(noteName);
      }
    } catch (error) {
      console.warn(`Failed to play piano note ${noteName}:`, error);
    }
  }

  /**
   * Play a drum sound using the sampled drum kit
   */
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
      this.drumkit.triggerAttackRelease(noteName, '2n', undefined, normalizedVelocity);
      console.log(`🥁 DRUM SUCCESS: Played ${noteName}`);
    } catch (error) {
      console.warn(`🥁 DRUM FAILED: ${noteName} - ${error}`);
      // Fallback to kick drum
      try {
        this.drumkit.triggerAttackRelease('C1', '2n', undefined, normalizedVelocity);
        console.log(`🥁 DRUM FALLBACK: Used C1 kick instead`);
      } catch (fallbackError) {
        console.warn(`🥁 DRUM FALLBACK FAILED:`, fallbackError);
      }
    }
  }

  /**
   * Ensure audio context is initialized
   */
  private async ensureAudioInitialized(): Promise<void> {
    if (!this.isAudioInitialized) {
      try {
        if (Tone.getContext().state !== 'running') {
          await Tone.start();
        }
        this.isAudioInitialized = true;
        console.log('Audio context initialized');
      } catch (error) {
        console.error('Failed to initialize audio context:', error);
        throw error;
      }
    }
  }

  /**
   * Convert MIDI note number to note name with octave
   */
  private midiNoteToNoteName(midiNote: number): string {
    const octave = Math.floor(midiNote / 12) - 1; // MIDI note 60 = C4
    const noteIndex = midiNote % 12;
    return NOTE_NAMES[noteIndex] + octave;
  }

  /**
   * Map piano keys to drum sounds using musical pattern-based approach
   */
  private mapPianoToDrum(pianoNote: number): number {
    const noteInOctave = pianoNote % 12;

    switch (noteInOctave) {
      case 0: // C
      case 1: // C#
        return 36; // Kick

      case 2: // D
      case 3: // D#
        return 38; // Snare

      case 4: // E
      case 5: // F
        return 42; // Hi Hat

      case 6: // F#
      case 7: // G
        return 45; // Tom

      case 8: // G#
        return 41; // Floor Tom

      case 9: // A
        return 51; // Ride

      case 10: // A#
      case 11: // B
        return 49; // Crash

      default:
        return 42; // Default to Hi Hat
    }
  }

  /**
   * Check if a MIDI note is mapped to a drum instrument
   */
  private isDrumNoteMapped(midiNote: number): boolean {
    // Import DRUM_MAPPING from constants
    const { DRUM_MAPPING } = require('../utils/constants');
    return midiNote in DRUM_MAPPING;
  }

  /**
   * Get the current audio initialization status
   */
  isInitialized(): boolean {
    return this.isAudioInitialized && this.piano !== null && this.drumkit !== null;
  }

  /**
   * Get the number of loaded audio objects
   */
  getLoadedObjectCount(): number {
    let count = 0;
    if (this.piano) {
      count++;
    }
    if (this.drumkit) {
      count++;
    }
    return count;
  }
}
