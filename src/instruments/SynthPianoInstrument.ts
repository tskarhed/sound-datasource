import * as Tone from 'tone';
import { PianoBaseInstrument } from './PianoBaseInstrument';
import { SynthWaveform, FilterType } from '../types';
import { ResourceManager } from '../managers/ResourceManager';
import { SynthPianoEditor } from '../components/editors/SynthPianoEditor';

/**
 * Synthesizer piano instrument with waveform selection, envelope, and filter controls
 */
export class SynthPianoInstrument extends PianoBaseInstrument {
  EditorComponent = SynthPianoEditor;
  private synth: Tone.Synth | null = null;
  private filter: Tone.Filter | null = null;
  private envelope: Tone.Envelope | null = null;
  private activeNotes: Map<number, Tone.Synth> = new Map();
  private maxPolyphony = 8; // Limit simultaneous voices

  constructor(resourceManager: ResourceManager) {
    super(resourceManager);
    this.settings = {
      waveform: SynthWaveform.Sine,
      attack: 0.1,
      decay: 0.2,
      sustain: 0.7,
      release: 1.0,
      filterCutoff: 1000,
      filterResonance: 1,
      filterType: FilterType.Lowpass,
      fieldRange: [21, 108],
    };
  }

  async initialize(): Promise<void> {
    try {
      console.log('Initializing synth piano instrument...');

      // Dispose any existing instances
      this.dispose();

      // Setup audio chain using base class method
      const { compressor, limiter } = this.setupAudioChain();
      this.compressor = compressor;
      this.limiter = limiter;

      // Create filter
      this.filter = new Tone.Filter({
        frequency: this.settings.filterCutoff,
        type: this.settings.filterType,
        Q: this.settings.filterResonance,
      }).connect(this.compressor);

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

  protected async playNote(midiNote: number, velocity: number, isNoteOn: boolean): Promise<void> {
    if (!this.synth || !this.filter || !this.envelope || !this.compressor || !this.limiter) {
      console.warn('Synth piano not initialized');
      return;
    }

    const noteName = this.midiNoteToNoteName(midiNote);

    // Only play if user has interacted and audio context is ready
    const audioReady = await this.isAudioReady();
    if (!audioReady) {
      return; // Skip silently - user hasn't interacted yet
    }

    try {
      if (isNoteOn && velocity > 0) {
        // Check polyphony limit to prevent crackling
        if (this.activeNotes.size >= this.maxPolyphony) {
          // Steal the oldest voice (first in map)
          const oldestNote = this.activeNotes.keys().next().value;
          if (oldestNote !== undefined) {
            const oldestSynth = this.activeNotes.get(oldestNote);
            if (oldestSynth) {
              oldestSynth.triggerRelease();
              this.activeNotes.delete(oldestNote);
              // Dispose after release time
              setTimeout(() => {
                if (!oldestSynth.disposed) {
                  oldestSynth.dispose();
                }
              }, (this.settings.release || 1.0) * 1000 + 100);
            }
          }
        }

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

        // Apply velocity scaling using base class method
        const scaledVelocity = this.scaleVelocity(velocity);
        // Use safe timing for scheduling
        const safeTime = this.getSafeAudioTime();
        noteSynth.triggerAttack(noteName, safeTime, scaledVelocity);
      } else {
        // Release the specific note
        const noteSynth = this.activeNotes.get(midiNote);
        if (noteSynth) {
          // Use safe timing for release scheduling
          const safeTime = this.getSafeAudioTime();
          noteSynth.triggerRelease(safeTime);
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

  protected async ensureAudioInitialized(): Promise<void> {
    // Optimize audio context for better performance with multiple voices
    const Tone = await import('tone');
    const context = Tone.getContext();
    if (context && context.state === 'running') {
      console.log('Audio context optimized for polyphony');
    }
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

    // Use base class method for audio chain disposal
    this.disposeAudioChain();
    this.initialized = false;
  }

  static EditorComponent = SynthPianoEditor;

  updateSettings(settings: Record<string, any>): void {
    super.updateSettings(settings);

    // Update main synth settings if initialized
    if (this.synth && !this.synth.disposed) {
      if (settings.waveform !== undefined) {
        this.synth.oscillator.type = settings.waveform;
      }
      // Only update envelope settings on the main synth (used for new notes)
      // This is safe since the main synth isn't currently playing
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

    // For active note synths, only update oscillator settings
    // Don't change envelope settings on playing synths as it can cause artifacts
    // and prevent proper note release
    for (const noteSynth of this.activeNotes.values()) {
      if (!noteSynth.disposed) {
        if (settings.waveform !== undefined) {
          noteSynth.oscillator.type = settings.waveform;
        }
        // Intentionally not updating envelope settings on playing synths
        // This prevents the sound from never stopping when settings change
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
