import * as Tone from 'tone';
import { BaseInstrument } from './Instrument';
import { MyQuery, SynthWaveform, FilterType } from '../types';
import { MIDI_CONSTANTS, NOTE_NAMES } from '../utils/constants';
import { ResourceManager } from '../managers/ResourceManager';

/**
 * Synthesizer piano instrument with waveform selection, envelope, and filter controls
 */
export class SynthPianoInstrument extends BaseInstrument {
  private synth: Tone.Synth | null = null;
  private filter: Tone.Filter | null = null;
  private envelope: Tone.Envelope | null = null;
  private resourceManager: ResourceManager;
  private activeNotes: Map<number, Tone.Synth> = new Map();

  constructor(resourceManager: ResourceManager) {
    super();
    this.resourceManager = resourceManager;
    this.settings = {
      waveform: SynthWaveform.Sine,
      attack: 0.1,
      decay: 0.2,
      sustain: 0.7,
      release: 1.0,
      filterCutoff: 1000,
      filterResonance: 1,
      filterType: FilterType.Lowpass,
    };
  }

  async initialize(): Promise<void> {
    try {
      console.log('Initializing synth piano instrument...');

      // Dispose any existing instances
      this.dispose();

      // Create filter
      this.filter = new Tone.Filter({
        frequency: this.settings.filterCutoff,
        type: this.settings.filterType,
        Q: this.settings.filterResonance,
      }).toDestination();

      // Create envelope
      this.envelope = new Tone.Envelope({
        attack: this.settings.attack,
        decay: this.settings.decay,
        sustain: this.settings.sustain,
        release: this.settings.release,
      });

      // Create synth with envelope
      this.synth = new Tone.Synth({
        oscillator: {
          type: this.settings.waveform,
        },
        envelope: {
          attack: this.settings.attack,
          decay: this.settings.decay,
          sustain: this.settings.sustain,
          release: this.settings.release,
        },
      }).connect(this.filter);

      this.resourceManager.registerAudioObject(this.synth);
      this.resourceManager.registerAudioObject(this.filter);
      this.resourceManager.registerAudioObject(this.envelope);

      this.initialized = true;
      console.log('Synth piano instrument initialized successfully');
    } catch (error) {
      console.error('Failed to initialize synth piano instrument:', error);
      throw error;
    }
  }

  async handleMidiMessage(event: MIDIMessageEvent, target?: MyQuery): Promise<void> {
    if (!event.data || event.data.length < 3) {
      return;
    }

    // Apply settings from query if provided
    if (target?.synthPianoSettings) {
      this.updateSettings(target.synthPianoSettings);
    }

    const [status, note, velocity] = event.data;
    const messageType = status & 0xf0;

    if (messageType === MIDI_CONSTANTS.NOTE_ON || messageType === MIDI_CONSTANTS.NOTE_OFF) {
      const isNoteOn = messageType === MIDI_CONSTANTS.NOTE_ON && velocity > 0;
      await this.playNote(note, velocity, isNoteOn);
    }
  }

  private async playNote(midiNote: number, velocity: number, isNoteOn: boolean): Promise<void> {
    if (!this.synth || !this.filter || !this.envelope) {
      console.warn('Synth piano not initialized');
      return;
    }

    await this.ensureAudioInitialized();

    const noteName = this.midiNoteToNoteName(midiNote);
    const normalizedVelocity = velocity / MIDI_CONSTANTS.MAX_VELOCITY;

    try {
      if (isNoteOn && velocity > 0) {
        // Create a new synth instance for this note to allow polyphony
        const noteSynth = new Tone.Synth({
          oscillator: {
            type: this.settings.waveform,
          },
          envelope: {
            attack: this.settings.attack,
            decay: this.settings.decay,
            sustain: this.settings.sustain,
            release: this.settings.release,
          },
        }).connect(this.filter);

        this.activeNotes.set(midiNote, noteSynth);
        this.resourceManager.registerAudioObject(noteSynth);

        noteSynth.triggerAttack(noteName, undefined, normalizedVelocity);
      } else {
        // Release the specific note
        const noteSynth = this.activeNotes.get(midiNote);
        if (noteSynth) {
          noteSynth.triggerRelease();
          this.activeNotes.delete(midiNote);
          // Dispose after release time
          setTimeout(() => {
            if (!noteSynth.disposed) {
              noteSynth.dispose();
            }
          }, (this.settings.release || 1.0) * 1000 + 100);
        }
      }
    } catch (error) {
      console.warn(`Failed to play synth piano note ${noteName}:`, error);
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
    // Dispose all active note synths
    for (const noteSynth of this.activeNotes.values()) {
      if (!noteSynth.disposed) {
        noteSynth.dispose();
      }
    }
    this.activeNotes.clear();

    // Dispose main components
    if (this.synth && !this.synth.disposed) {
      this.synth.dispose();
    }
    if (this.filter && !this.filter.disposed) {
      this.filter.dispose();
    }
    if (this.envelope && !this.envelope.disposed) {
      this.envelope.dispose();
    }

    this.synth = null;
    this.filter = null;
    this.envelope = null;
    this.initialized = false;
  }

  updateSettings(settings: Record<string, any>): void {
    super.updateSettings(settings);

    // Update main synth settings if initialized
    if (this.synth && !this.synth.disposed) {
      if (settings.waveform !== undefined) {
        this.synth.oscillator.type = settings.waveform;
      }
      if (settings.attack !== undefined) {
        this.synth.envelope.attack = settings.attack;
      }
      if (settings.decay !== undefined) {
        this.synth.envelope.decay = settings.decay;
      }
      if (settings.sustain !== undefined) {
        this.synth.envelope.sustain = settings.sustain;
      }
      if (settings.release !== undefined) {
        this.synth.envelope.release = settings.release;
      }
    }

    // Update all active note synths with new settings
    for (const noteSynth of this.activeNotes.values()) {
      if (!noteSynth.disposed) {
        if (settings.waveform !== undefined) {
          noteSynth.oscillator.type = settings.waveform;
        }
        if (settings.attack !== undefined) {
          noteSynth.envelope.attack = settings.attack;
        }
        if (settings.decay !== undefined) {
          noteSynth.envelope.decay = settings.decay;
        }
        if (settings.sustain !== undefined) {
          noteSynth.envelope.sustain = settings.sustain;
        }
        if (settings.release !== undefined) {
          noteSynth.envelope.release = settings.release;
        }
      }
    }

    // Update filter settings if initialized
    if (this.filter && !this.filter.disposed) {
      if (settings.filterCutoff !== undefined) {
        this.filter.frequency.value = settings.filterCutoff;
      }
      if (settings.filterResonance !== undefined) {
        this.filter.Q.value = settings.filterResonance;
      }
      if (settings.filterType !== undefined) {
        this.filter.type = settings.filterType;
      }
    }
  }
}
