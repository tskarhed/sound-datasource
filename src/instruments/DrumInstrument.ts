import * as Tone from 'tone';
import { BaseInstrument } from './Instrument';
import { MyQuery } from '../types';
import {
  MIDI_CONSTANTS,
  DRUM_SAMPLE_URLS,
  SAMPLE_BASE_URLS,
  DRUM_MAPPING,
  DRUM_ORDER,
  AUDIO_CONSTANTS,
} from '../utils/constants';
import { ResourceManager } from '../managers/ResourceManager';
import { CircularDataFrame, FieldType } from '@grafana/data';
import { DrumEditor } from '../components/editors/DrumEditor';

/**
 * Drum instrument with its own MIDI handling and settings
 */
export class DrumInstrument extends BaseInstrument {
  private drumkit: Tone.Sampler | null = null;
  private resourceManager: ResourceManager;
  private compressor: Tone.Compressor | null = null;
  private limiter: Tone.Limiter | null = null;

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

      // Create compressor to prevent clipping and reduce crackling
      this.compressor = new Tone.Compressor({
        threshold: -12, // More aggressive threshold
        ratio: 8, // Higher ratio for more compression
        attack: 0.001, // Faster attack to catch peaks
        release: 0.05, // Faster release
      });

      // Create limiter to catch any remaining peaks
      this.limiter = new Tone.Limiter(-3); // Hard limit at -3dB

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
      }).connect(this.compressor);

      // Connect compressor to limiter to destination
      this.compressor.connect(this.limiter);
      this.limiter.toDestination();

      this.resourceManager.registerAudioObject(this.drumkit);
      this.resourceManager.registerAudioObject(this.compressor);
      this.resourceManager.registerAudioObject(this.limiter);

      // Wait for samples to load
      await Tone.loaded();
      this.initialized = true;
      console.log('Drum instrument initialized successfully');
    } catch (error) {
      console.error('Failed to initialize drum instrument:', error);
      throw error;
    }
  }

  private async playDrumSound(midiNote: number, velocity: number): Promise<void> {
    console.log(`🥁 DRUM PLAY: MIDI note ${midiNote}, velocity ${velocity}`);

    if (!this.drumkit || velocity === 0) {
      console.warn(`🥁 DRUM BLOCKED: drumkit=${!!this.drumkit}, velocity=${velocity}`);
      return;
    }

    await this.ensureAudioInitialized();

    const noteName = this.getNoteName(midiNote);
    const drumName = this.getDrumName(midiNote);
    const normalizedVelocity = velocity / MIDI_CONSTANTS.MAX_VELOCITY;

    console.log(`🥁 DRUM TRIGGER: ${drumName} (${noteName}) (MIDI ${midiNote}) with velocity ${normalizedVelocity}`);

    try {
      await Tone.loaded();
      // Apply velocity scaling to reduce overall volume and prevent clipping
      const scaledVelocity = normalizedVelocity * 0.6; // More aggressive volume reduction
      this.drumkit.triggerAttackRelease(noteName, this.settings.duration, undefined, scaledVelocity);
      console.log(`🥁 DRUM SUCCESS: Played ${drumName} (${noteName})`);
    } catch (error) {
      console.error(`🥁 DRUM FAILED: ${drumName} (${noteName}) - ${error}`);
      // No fallback - let the error surface so we can fix the actual issue
    }
  }

  /**
   * Get drum name for a MIDI note number
   * Maps MIDI note to drum name for series naming
   * This is the single source of truth for drum mapping
   */
  getDrumName(midiNote: number): string {
    // First check if we have a specific mapping for this note
    if (DRUM_MAPPING[midiNote]) {
      return DRUM_MAPPING[midiNote];
    }

    // Map all other notes to drum names based on note position within octave
    const noteInOctave = midiNote % 12;

    // Map each note in the octave to a different drum
    const drumMapping = [
      'Kick', // 0 - C
      'Snare', // 1 - C#
      'Floor Tom', // 2 - D
      'Hi Hat', // 3 - D#
      'Tom', // 4 - E
      'Crash', // 5 - F
      'Ride', // 6 - F#
      'Floor Tom', // 7 - G (variation)
      'Hi Hat', // 8 - G# (Open Hi-Hat)
      'Tom', // 9 - A (variation)
      'Tom', // 10 - A# (variation)
      'Tom', // 11 - B (variation)
    ];

    return drumMapping[noteInOctave];
  }

  /**
   * Check if a MIDI note is mapped to a drum instrument
   */
  isDrumNoteMapped(midiNote: number): boolean {
    return midiNote in DRUM_MAPPING;
  }

  /**
   * Map piano note to drum if needed
   * Used for converting piano MIDI notes to drum equivalents
   */
  mapPianoToDrum(pianoNote: number): number {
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
   * Get note name for a MIDI note number
   * Maps MIDI note to note name for Tone.Sampler
   * Uses consistent mapping with drum names
   */
  private getNoteName(midiNote: number): string {
    // Get the drum name first to ensure consistency
    const drumName = this.getDrumName(midiNote);

    // Map drum name to corresponding note name for Tone.Sampler
    const instrumentToNote: Record<string, string> = {
      Kick: 'C1',
      Snare: 'D1',
      'Floor Tom': 'F1',
      'Hi Hat': 'F#1',
      Tom: 'A1',
      Crash: 'C#2',
      Ride: 'D#2',
    };

    return instrumentToNote[drumName];
  }

  /**
   * Create a data frame with drum-specific fields
   */
  createDataFrame(target: MyQuery): CircularDataFrame {
    const dataFrame = new CircularDataFrame({
      capacity: AUDIO_CONSTANTS.DEFAULT_CAPACITY,
    });

    dataFrame.name = target.midiInput || 'Drum MIDI Input';
    dataFrame.addField({ name: 'time', type: FieldType.time, config: {} });

    // Add drum fields in consistent order
    for (const instrumentName of DRUM_ORDER) {
      dataFrame.addField({ name: instrumentName, type: FieldType.number });
    }

    return dataFrame;
  }

  /**
   * Process MIDI message, handle audio playback, and publish data to the stream
   */
  async processMidiMessageAndPublish(
    event: MIDIMessageEvent,
    dataFrame: CircularDataFrame,
    target?: MyQuery
  ): Promise<void> {
    if (!event.data || event.data.length < 3) {
      dataFrame.add({ time: Date.now() });
      return;
    }

    // Apply settings from query if provided
    if (target?.instrumentSettings) {
      this.updateSettings(target.instrumentSettings);
    }

    const [status, note, velocity] = event.data;
    const messageType = status & 0xf0;

    // Handle audio playback
    if (messageType === MIDI_CONSTANTS.NOTE_ON || messageType === MIDI_CONSTANTS.NOTE_OFF) {
      const isNoteOn = messageType === MIDI_CONSTANTS.NOTE_ON && velocity > 0;

      if (isNoteOn && velocity > 0) {
        await this.playDrumSound(note, velocity);
      }
    }

    // Process data for the stream
    let drumNote = note;

    // Map piano note to drum if needed
    if (!this.isDrumNoteMapped(note)) {
      drumNote = this.mapPianoToDrum(note);
    }

    const instrumentName = this.getDrumName(drumNote);
    if (instrumentName) {
      const value = messageType === MIDI_CONSTANTS.NOTE_OFF || velocity === 0 ? null : velocity;
      dataFrame.add({ time: Date.now(), [instrumentName]: value });
    } else {
      // Add empty row for unmapped notes
      dataFrame.add({ time: Date.now() });
    }
  }

  dispose(): void {
    if (this.drumkit && !this.drumkit.disposed) {
      this.drumkit.dispose();
    }
    if (this.compressor && !this.compressor.disposed) {
      this.compressor.dispose();
    }
    if (this.limiter && !this.limiter.disposed) {
      this.limiter.dispose();
    }
    this.drumkit = null;
    this.compressor = null;
    this.limiter = null;
    this.initialized = false;
  }

  static EditorComponent = DrumEditor;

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
