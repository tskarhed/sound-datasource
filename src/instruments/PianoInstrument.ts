import { PianoBaseInstrument } from './PianoBaseInstrument';
import { PianoEditor } from '../components/editors/PianoEditor';
import { PIANO_SAMPLE_URLS } from '../utils/constants';

export class PianoInstrument extends PianoBaseInstrument {
  protected piano: any = null;
  EditorComponent = PianoEditor;

  /**
   * Initialize the piano instrument (sampler)
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    const Tone = await import('tone');

    // Create piano sampler with Tone.js salamander samples
    try {
      // Use external piano samples from Tone.js salamander
      const pianoUrls = Object.fromEntries(
        Object.entries(PIANO_SAMPLE_URLS).map(([note, filename]) => [
          note,
          `https://tonejs.github.io/audio/salamander/${filename}`,
        ])
      );

      this.piano = new Tone.Sampler({
        urls: pianoUrls,
        release: 1,
        onload: () => {
          console.log('✅ Piano samples loaded from Tone.js salamander');
          this.initialized = true;
        },
        onerror: (error: any) => {
          console.error('❌ Failed to load piano samples:', error);
        },
      }).toDestination();

      // Wait for samples to load before considering initialized
      await Tone.loaded();
      this.initialized = true;
      console.log('✅ Piano sampler ready');

      // Register for cleanup
      this.resourceManager.registerAudioObject(this.piano);
    } catch (error) {
      console.error('❌ Failed to create piano sampler:', error);
      throw error;
    }
  }

  /**
   * Play a note on the piano
   */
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

    // Only play if user has interacted and audio context is ready
    const audioReady = await this.isAudioReady();
    if (!audioReady) {
      return; // Skip silently - user hasn't interacted yet
    }

    // Ensure sampler buffers are loaded before playing
    if (!this.piano.loaded) {
      console.log(`🎹 Piano: Buffers not ready yet, skipping note ${this.midiNoteToNoteName(midiNote)}`);
      return;
    }

    const noteName = this.midiNoteToNoteName(midiNote);

    try {
      if (isNoteOn && velocity > 0) {
        // Apply velocity scaling using base class method
        const scaledVelocity = this.scaleVelocity(velocity);
        // Use safe timing for scheduling
        const safeTime = this.getSafeAudioTime();
        this.piano.triggerAttack(noteName, safeTime, scaledVelocity);
      } else {
        // Use safe start time for release scheduling
        const safeTime = this.getSafeAudioTime();
        this.piano.triggerRelease(noteName, safeTime);
      }
    } catch (error) {
      console.warn(`Failed to play piano note ${noteName}:`, error);
    }
  }

  dispose(): void {
    if (this.piano && !this.piano.disposed) {
      this.piano.dispose();
      this.piano = undefined;
      this.initialized = false;
    }
  }
}
