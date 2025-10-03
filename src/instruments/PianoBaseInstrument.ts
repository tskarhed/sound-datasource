import { BaseInstrument } from './Instrument';
import { MyQuery } from '../types';
import { MIDI_CONSTANTS, NOTE_NAMES, AUDIO_CONSTANTS } from '../utils/constants';
import { ResourceManager } from '../managers/ResourceManager';
import { CircularDataFrame, FieldType } from '@grafana/data';

/**
 * Base class for piano-like instruments (Piano and SynthPiano)
 * Provides common functionality for instruments that play musical notes
 */
export abstract class PianoBaseInstrument extends BaseInstrument {
  protected resourceManager: ResourceManager;
  protected compressor: any = null;
  protected limiter: any = null;

  constructor(resourceManager: ResourceManager) {
    super();
    this.resourceManager = resourceManager;
  }

  /**
   * Common audio processing chain setup
   */
  protected setupAudioChain(): { compressor: any; limiter: any } {
    const Tone = require('tone');

    // Create compressor to prevent clipping and reduce crackling
    const compressor = new Tone.Compressor({
      threshold: -12, // More aggressive threshold
      ratio: 8, // Higher ratio for more compression
      attack: 0.001, // Faster attack to catch peaks
      release: 0.05, // Faster release
    });

    // Create limiter to catch any remaining peaks
    const limiter = new Tone.Limiter(-3); // Hard limit at -3dB

    // Connect compressor to limiter to destination
    compressor.connect(limiter);
    limiter.toDestination();

    // Register for cleanup
    this.resourceManager.registerAudioObject(compressor);
    this.resourceManager.registerAudioObject(limiter);

    return { compressor, limiter };
  }

  /**
   * Common note playing logic with velocity scaling
   */
  protected scaleVelocity(velocity: number): number {
    const normalizedVelocity = velocity / MIDI_CONSTANTS.MAX_VELOCITY;
    return normalizedVelocity * 0.6; // More aggressive volume reduction
  }

  /**
   * Common disposal logic for audio chain
   */
  protected disposeAudioChain(): void {
    if (this.compressor && !this.compressor.disposed) {
      this.compressor.dispose();
    }
    if (this.limiter && !this.limiter.disposed) {
      this.limiter.dispose();
    }
    this.compressor = null;
    this.limiter = null;
  }

  /**
   * Convert MIDI note number to note name with octave
   */
  public midiNoteToNoteName(midiNote: number): string {
    const octave = Math.floor(midiNote / 12) - 1; // MIDI note 60 = C4
    const noteIndex = midiNote % 12;
    return NOTE_NAMES[noteIndex] + octave;
  }

  /**
   * Common MIDI message parsing for piano instruments
   */
  protected parseMidiMessage(event: MIDIMessageEvent): { note: number; velocity: number; isNoteOn: boolean } | null {
    if (!event.data || event.data.length < 3) {
      return null;
    }

    const [status, note, velocity] = event.data;
    const messageType = status & 0xf0;

    if (messageType === MIDI_CONSTANTS.NOTE_ON || messageType === MIDI_CONSTANTS.NOTE_OFF) {
      const isNoteOn = messageType === MIDI_CONSTANTS.NOTE_ON && velocity > 0;
      return { note, velocity, isNoteOn };
    }

    return null;
  }

  /**
   * Create a data frame with piano-specific fields
   */
  createDataFrame(target: MyQuery): CircularDataFrame {
    const dataFrame = new CircularDataFrame({
      capacity: AUDIO_CONSTANTS.DEFAULT_CAPACITY,
    });

    dataFrame.name = target.midiInput || 'Piano MIDI Input';
    dataFrame.addField({ name: 'time', type: FieldType.time, config: {} });

    // Add piano fields based on field range
    const startIndex = target.instrumentSettings?.fieldRange?.[0] || MIDI_CONSTANTS.MIDI_FIELDS_START_INDEX;
    const endIndex = target.instrumentSettings?.fieldRange?.[1] || MIDI_CONSTANTS.MIDI_FIELDS_END_INDEX;

    for (let i = endIndex; i >= startIndex; i--) {
      dataFrame.addField({
        name: this.midiNoteToNoteName(i),
        type: FieldType.number,
      });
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

    // Always publish data FIRST
    if (messageType === MIDI_CONSTANTS.NOTE_ON || messageType === MIDI_CONSTANTS.NOTE_OFF) {
      const noteName = this.midiNoteToNoteName(note);
      const value = messageType === MIDI_CONSTANTS.NOTE_OFF || velocity === 0 ? null : velocity;
      dataFrame.add({ time: Date.now(), [noteName]: value });
    } else {
      // Add empty row for non-note messages
      dataFrame.add({ time: Date.now() });
    }

    // Then attempt audio (with absolutely no chance of affecting data flow)
    if (messageType === MIDI_CONSTANTS.NOTE_ON || messageType === MIDI_CONSTANTS.NOTE_OFF) {
      const isNoteOn = messageType === MIDI_CONSTANTS.NOTE_ON && velocity > 0;

      // Audio attempt with complete isolation
      this.playNoteSafely(note, velocity, isNoteOn);
    }
  }

  /**
   * Safely attempt to play note without affecting data flow
   */
  private playNoteSafely(midiNote: number, velocity: number, isNoteOn: boolean): void {
    // Fire and forget - catch all errors to ensure never affects main flow
    this.playNote(midiNote, velocity, isNoteOn).catch((audioError) => {
      // Data already published, just log the audio issue
      console.log(`🎵 Audio attempted but user interaction was required`);
    });
  }

  /**
   * Abstract method for playing notes - must be implemented by subclasses
   */
  protected abstract playNote(midiNote: number, velocity: number, isNoteOn: boolean): Promise<void>;
}
