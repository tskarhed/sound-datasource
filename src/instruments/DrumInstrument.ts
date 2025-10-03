import * as Tone from 'tone';
import { BaseInstrument } from './Instrument';
import { MyQuery } from '../types';
import { MIDI_CONSTANTS, SAMPLE_BASE_URLS, DRUM_ORDER, AUDIO_CONSTANTS } from '../utils/constants';
import { ResourceManager } from '../managers/ResourceManager';
import { CircularDataFrame, FieldType } from '@grafana/data';
import { DrumEditor } from '../components/editors/DrumEditor';

/**
 * Simplified drum instrument using Tone.Player for minimal overhead
 */
export class DrumInstrument extends BaseInstrument {
  EditorComponent = DrumEditor;

  private players: Map<string, Tone.Player> = new Map();
  private resourceManager: ResourceManager;

  // Simplified mapping based on available samples
  private drumSamples = {
    35: 'kick.wav', // Kick Drum 2
    36: 'kick.wav', // Kick Drum 1
    37: 'snare.wav', // Side Stick
    38: 'snare.wav', // Snare Drum 1
    39: 'snare.wav', // Hand Clap
    40: 'snare.wav', // Snare Drum 2
    41: 'tom.wav', // Low Tom
    42: 'hihat_closed.wav', // Closed Hi Hat
    43: 'tom.wav', // Low Tom
    44: 'hihat_closed.wav', // Pedal Hi Hat
    45: 'tom.wav', // Mid Tom
    46: 'hihat_open.wav', // Open Hi Hat
    47: 'tom.wav', // Mid Tom
    48: 'floor_tom.wav', // High Tom
    49: 'crash.wav', // Crash Cymbal 1
    50: 'floor_tom.wav', // High Tom
    51: 'ride.wav', // Ride Cymbal 1
    52: 'crash.wav', // Chinese Cymbal
    53: 'ride.wav', // Ride Bell
    54: 'ride_crash.wav', // Tambourine
    55: 'crash.wav', // Splash Cymbal
    56: 'ride_crash.wav', // Cowbell
    57: 'crash.wav', // Crash Cymbal 2
    58: 'ride_crash.wav', // Vibra Slap
    59: 'ride.wav', // Ride Cymbal 2
  };

  constructor(resourceManager: ResourceManager) {
    super();
    this.resourceManager = resourceManager;
    this.settings = {};
  }

  async initialize(): Promise<void> {
    try {
      console.log('Initializing simplified drum instrument...');

      // Dispose any existing players
      this.players.forEach((player) => {
        if (!player.disposed) {
          player.dispose();
        }
      });
      this.players.clear();

      // Load all drum samples as Tone.Player instances
      for (const [midiNote, filename] of Object.entries(this.drumSamples)) {
        const player = new Tone.Player({
          url: `${SAMPLE_BASE_URLS.DRUMS}${filename}`,
          onload: () => {
            console.log(`✅ DRUM: Sample ${filename} loaded successfully`);
          },
          onerror: (error) => {
            console.error(`❌ DRUM: Failed to load sample ${filename}:`, error);
          },
        }).toDestination();
        this.players.set(midiNote, player);
        this.resourceManager.registerAudioObject(player);
      }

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
    if (velocity === 0) {
      return;
    }

    let player = this.players.get(midiNote.toString());

    // If no player exists for this MIDI note, create one dynamically
    if (!player) {
      const Tone = await import('tone');
      const sampleFile = this.getSampleForMidiNote(midiNote);
      if (sampleFile) {
        player = new Tone.Player({
          url: `${SAMPLE_BASE_URLS.DRUMS}${sampleFile}`,
          onload: () => {
            console.log(`✅ DRUM: Dynamic sample ${sampleFile} loaded for MIDI ${midiNote}`);
          },
          onerror: (error) => {
            console.error(`❌ DRUM: Failed to load dynamic sample ${sampleFile} for MIDI ${midiNote}:`, error);
          },
        }).toDestination();

        this.players.set(midiNote.toString(), player);
        this.resourceManager.registerAudioObject(player);

        // Wait for the sample to load
        await Tone.loaded();
      } else {
        console.warn(`🥁 DRUM: No sample file found for MIDI ${midiNote}`);
        return;
      }
    }

    // Only play if user has interacted and audio context is ready
    const audioReady = await this.isAudioReady();
    if (!audioReady) {
      return; // Skip silently - user hasn't interacted yet
    }

    // Check if player is loaded
    if (!player.loaded) {
      console.warn(`🥁 DRUM: Sample for MIDI ${midiNote} not yet loaded`);
      return;
    }

    try {
      // Set volume based on velocity (0-127 to -60dB to 0dB)
      const Tone = await import('tone');
      const volume = Tone.gainToDb(velocity / 127);
      player.volume.value = volume;

      // Get drum name for logging
      const drumName = this.getDrumName(midiNote);

      // Start player with safe timing
      player.start(this.getSafeAudioTime());
      console.log(`🥁 DRUM: Played MIDI ${midiNote} with velocity ${velocity}, volume ${player.volume.value}dB`);
      console.log(`🥁 DRUM: Started drum: ${drumName}`);
    } catch (audioError) {
      console.warn(`🥁 DRUM: Audio playback failed: ${audioError}`);
      // Continue - data will still be published
    }
  }

  /**
   * Get sample file for a MIDI note number (cyclic fallback for unmapped notes)
   */
  private getSampleForMidiNote(midiNote: number): string | null {
    // First check if it's directly mapped
    if (this.drumSamples[midiNote as keyof typeof this.drumSamples]) {
      return this.drumSamples[midiNote as keyof typeof this.drumSamples];
    }

    // For unmapped notes, cycle through available samples
    const availableSamples = Object.values(this.drumSamples);
    if (availableSamples.length > 0) {
      const cycleIndex = midiNote % availableSamples.length;
      return availableSamples[cycleIndex];
    }

    return null;
  }

  /**
   * Get drum name for a MIDI note number
   * Simplified mapping based on available samples
   */
  getDrumName(midiNote: number): string {
    // Use the same cyclic logic as getSampleForMidiNote
    const sampleFile = this.getSampleForMidiNote(midiNote);

    // Map sample files to simple series names
    const sampleToNameMap: Record<string, string> = {
      'kick.wav': 'Kick',
      'snare.wav': 'Snare',
      'hihat_closed.wav': 'Hi Hat Closed',
      'hihat_open.wav': 'Hi Hat Open',
      'tom.wav': 'Tom',
      'floor_tom.wav': 'Floor Tom',
      'crash.wav': 'Crash',
      'ride.wav': 'Ride',
      'ride_crash.wav': 'Ride Crash',
      'click.wav': 'Click',
    };

    if (sampleFile) {
      return sampleToNameMap[sampleFile] || 'Unknown';
    }

    return 'Unknown';
  }

  /**
   * Check if a MIDI note is mapped to a drum instrument
   */
  isDrumNoteMapped(midiNote: number): boolean {
    return midiNote in this.drumSamples;
  }

  /**
   * Map piano note to drum if needed
   * Simplified mapping for piano to drum conversion
   */
  mapPianoToDrum(pianoNote: number): number {
    // For notes outside GM drum range (35-59), cycle through GM drums
    if (pianoNote < 35 || pianoNote > 59) {
      const gmDrumNotes = Object.keys(this.drumSamples)
        .map(Number)
        .sort((a, b) => a - b);
      const cycleIndex = pianoNote % gmDrumNotes.length;
      return gmDrumNotes[cycleIndex];
    }

    // For notes within GM range, return as-is if mapped, otherwise map to closest
    if (this.isDrumNoteMapped(pianoNote)) {
      return pianoNote;
    }

    // Find closest GM drum note
    const gmDrumNotes = Object.keys(this.drumSamples)
      .map(Number)
      .sort((a, b) => a - b);
    let closest = gmDrumNotes[0];
    let minDistance = Math.abs(pianoNote - closest);

    for (const note of gmDrumNotes) {
      const distance = Math.abs(pianoNote - note);
      if (distance < minDistance) {
        minDistance = distance;
        closest = note;
      }
    }

    return closest;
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

    // Always publish data FIRST
    if (messageType === MIDI_CONSTANTS.NOTE_ON || messageType === MIDI_CONSTANTS.NOTE_OFF) {
      let drumNote = note;

      // Map piano note to drum if needed
      if (!this.isDrumNoteMapped(note)) {
        drumNote = this.mapPianoToDrum(note);
      }

      const instrumentName = this.getDrumName(drumNote);
      const value = messageType === MIDI_CONSTANTS.NOTE_OFF || velocity === 0 ? null : velocity;
      dataFrame.add({ time: Date.now(), [instrumentName]: value });
    } else {
      // Add empty row for non-note messages
      dataFrame.add({ time: Date.now() });
    }

    // Then attempt audio (with absolutely no chance of affecting data flow)
    if (messageType === MIDI_CONSTANTS.NOTE_ON || messageType === MIDI_CONSTANTS.NOTE_OFF) {
      const isNoteOn = messageType === MIDI_CONSTANTS.NOTE_ON && velocity > 0;

      if (isNoteOn && velocity > 0) {
        // Audio attempt with complete isolation
        this.playDrumSoundSafely(note, velocity);
      }
    }
  }

  /**
   * Safely attempt to play drum sound without affecting data flow
   */
  private playDrumSoundSafely(midiNote: number, velocity: number): void {
    // Fire and forget - catch all errors to ensure never affects main flow
    this.playDrumSound(midiNote, velocity).catch((audioError) => {
      // Data already published, just log the audio issue
      console.log(`🥁 Audio attempted but user interaction was required`);
    });
  }

  /**
   * Convert MIDI note number to note name for drums
   */
  midiNoteToNoteName(midiNote: number): string {
    // Import utility function
    const { midiNoteToNoteName } = require('../utils/constants');
    return midiNoteToNoteName(midiNote);
  }

  dispose(): void {
    this.players.forEach((player) => {
      if (!player.disposed) {
        player.dispose();
      }
    });
    this.players.clear();
    this.initialized = false;
  }

  updateSettings(settings: Record<string, any>): void {
    super.updateSettings(settings);
    // No settings to update for Tone.Player - it's much simpler!
  }
}
