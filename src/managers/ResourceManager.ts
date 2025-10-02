import * as Tone from 'tone';

/**
 * Manages cleanup and resource disposal for the MIDI DataSource
 * Prevents memory leaks and ensures proper cleanup of audio resources
 */
export class ResourceManager {
  private activeMidiInputs: Map<string, MIDIInput> = new Map();
  private activeMicrophoneStreams: Set<Tone.UserMedia> = new Set();
  private activeIntervals: Set<NodeJS.Timeout> = new Set();
  private audioObjects: Set<Tone.ToneAudioNode> = new Set();

  /**
   * Register a MIDI input for cleanup tracking
   */
  registerMidiInput(name: string, input: MIDIInput): void {
    this.activeMidiInputs.set(name, input);
  }

  /**
   * Register a microphone stream for cleanup tracking
   */
  registerMicrophoneStream(stream: Tone.UserMedia): void {
    this.activeMicrophoneStreams.add(stream);
  }

  /**
   * Register an interval for cleanup tracking
   */
  registerInterval(interval: NodeJS.Timeout): void {
    this.activeIntervals.add(interval);
  }

  /**
   * Register an audio object for cleanup tracking
   */
  registerAudioObject(audioObject: Tone.ToneAudioNode): void {
    this.audioObjects.add(audioObject);
  }

  /**
   * Unregister a MIDI input
   */
  unregisterMidiInput(name: string): void {
    this.activeMidiInputs.delete(name);
  }

  /**
   * Unregister a microphone stream
   */
  unregisterMicrophoneStream(stream: Tone.UserMedia): void {
    this.activeMicrophoneStreams.delete(stream);
  }

  /**
   * Unregister an interval
   */
  unregisterInterval(interval: NodeJS.Timeout): void {
    this.activeIntervals.delete(interval);
  }

  /**
   * Unregister an audio object
   */
  unregisterAudioObject(audioObject: Tone.ToneAudioNode): void {
    this.audioObjects.delete(audioObject);
  }

  /**
   * Clean up all registered resources
   */
  cleanup(): void {
    this.cleanupMidiInputs();
    this.cleanupMicrophoneStreams();
    this.cleanupIntervals();
    this.cleanupAudioObjects();
  }

  /**
   * Clean up MIDI inputs
   */
  private cleanupMidiInputs(): void {
    this.activeMidiInputs.forEach((input, name) => {
      try {
        if (input.onmidimessage) {
          input.onmidimessage = null;
        }
        console.log(`Cleaned up MIDI input: ${name}`);
      } catch (error) {
        console.warn(`Error cleaning up MIDI input ${name}:`, error);
      }
    });
    this.activeMidiInputs.clear();
  }

  /**
   * Clean up microphone streams
   */
  private cleanupMicrophoneStreams(): void {
    this.activeMicrophoneStreams.forEach((mic) => {
      try {
        mic.close();
        mic.dispose();
        console.log('Cleaned up microphone stream');
      } catch (error) {
        console.warn('Error cleaning up microphone stream:', error);
      }
    });
    this.activeMicrophoneStreams.clear();
  }

  /**
   * Clean up intervals
   */
  private cleanupIntervals(): void {
    this.activeIntervals.forEach((interval) => {
      try {
        clearInterval(interval);
        console.log('Cleaned up interval');
      } catch (error) {
        console.warn('Error cleaning up interval:', error);
      }
    });
    this.activeIntervals.clear();
  }

  /**
   * Clean up audio objects
   */
  private cleanupAudioObjects(): void {
    this.audioObjects.forEach((audioObject) => {
      try {
        if ('releaseAll' in audioObject && typeof audioObject.releaseAll === 'function') {
          audioObject.releaseAll();
        }
        // Don't dispose audio objects that might still be in use
        // They will be cleaned up when the DataSource is disposed
        console.log('Released audio object (not disposed to prevent errors)');
      } catch (error) {
        console.warn('Error cleaning up audio object:', error);
      }
    });
    // Don't clear the set, keep references for potential reuse
  }

  /**
   * Dispose all audio objects (called when DataSource is destroyed)
   */
  disposeAudioObjects(): void {
    this.audioObjects.forEach((audioObject) => {
      try {
        if ('dispose' in audioObject && typeof audioObject.dispose === 'function') {
          audioObject.dispose();
        }
        console.log('Disposed audio object');
      } catch (error) {
        console.warn('Error disposing audio object:', error);
      }
    });
    this.audioObjects.clear();
  }

  /**
   * Get the number of active resources
   */
  getResourceCount(): {
    midiInputs: number;
    microphoneStreams: number;
    intervals: number;
    audioObjects: number;
  } {
    return {
      midiInputs: this.activeMidiInputs.size,
      microphoneStreams: this.activeMicrophoneStreams.size,
      intervals: this.activeIntervals.size,
      audioObjects: this.audioObjects.size,
    };
  }

  /**
   * Check if there are any active resources
   */
  hasActiveResources(): boolean {
    return (
      this.activeMidiInputs.size > 0 ||
      this.activeMicrophoneStreams.size > 0 ||
      this.activeIntervals.size > 0 ||
      this.audioObjects.size > 0
    );
  }
}
