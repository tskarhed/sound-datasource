import { Observable, Subject, map, of, catchError } from 'rxjs';
import { DataQueryResponse, LoadingState } from '@grafana/data';
import { MyQuery } from '../types';
import { DataProcessor } from '../processors/DataProcessor';
import { AudioPlaybackManager } from './AudioPlaybackManager';
import { ResourceManager } from './ResourceManager';

/**
 * Manages MIDI input handling and data streaming
 * Separates MIDI input logic from the main DataSource class
 */
export class MidiInputManager {
  private dataProcessor: DataProcessor;
  private audioPlaybackManager: AudioPlaybackManager;
  private resourceManager: ResourceManager;

  constructor(
    dataProcessor: DataProcessor,
    audioPlaybackManager: AudioPlaybackManager,
    resourceManager: ResourceManager
  ) {
    this.dataProcessor = dataProcessor;
    this.audioPlaybackManager = audioPlaybackManager;
    this.resourceManager = resourceManager;
  }

  /**
   * Create a MIDI input stream for a specific target
   */
  createMidiInputStream(midiInput: string, target: MyQuery): Observable<DataQueryResponse> {
    console.log('Creating MIDI input stream for:', midiInput);

    const dataFrame = this.dataProcessor.createMidiDataFrame(target);
    const midiMessageStream = new Subject<MIDIMessageEvent>();

    this.initializeMidiInput(midiInput, midiMessageStream, target);

    return midiMessageStream.pipe(
      map((event) => {
        this.dataProcessor.addPolyphonicFields(dataFrame, event, target);
        return {
          data: [dataFrame],
          state: LoadingState.Streaming,
        };
      }),
      catchError((error) => {
        console.error('MIDI input stream error:', error);
        return of({
          data: [dataFrame],
          state: LoadingState.Error,
          error: {
            message: `Failed to access MIDI input: ${error.message}`,
            status: 400,
          },
        });
      })
    );
  }

  /**
   * Initialize MIDI input and set up event handlers
   */
  private async initializeMidiInput(
    midiInput: string,
    midiMessageStream: Subject<MIDIMessageEvent>,
    target: MyQuery
  ): Promise<void> {
    try {
      const access = await navigator.requestMIDIAccess();
      const inputs = Array.from(access.inputs.values());
      const midiInputObject = inputs.find((input) => input.name === midiInput);

      if (!midiInputObject) {
        const error = new Error(`MIDI input with name ${midiInput} not found`);
        console.error(error.message);
        midiMessageStream.error(error);
        return;
      }

      // Track the MIDI input for cleanup
      this.resourceManager.registerMidiInput(midiInput, midiInputObject);

      // Set up MIDI message handler
      midiInputObject.onmidimessage = (event) => {
        console.log('MIDI message received:', event);

        // Emit to data stream
        midiMessageStream.next(event);

        // Handle audio playback
        this.audioPlaybackManager.handleMidiMessage(event, target).catch((error) => {
          console.warn('Audio playback error:', error);
        });
      };

      console.log(`MIDI input ${midiInput} initialized successfully`);
    } catch (error) {
      console.error('Failed to initialize MIDI input:', error);
      midiMessageStream.error(error);
    }
  }

  /**
   * Get available MIDI inputs
   */
  async getAvailableMidiInputs(): Promise<MIDIInput[]> {
    try {
      const access = await navigator.requestMIDIAccess();
      return Array.from(access.inputs.values());
    } catch (error) {
      console.error('Failed to get MIDI inputs:', error);
      return [];
    }
  }

  /**
   * Check if MIDI is supported
   */
  isMidiSupported(): boolean {
    return 'requestMIDIAccess' in navigator;
  }

  /**
   * Validate MIDI input name
   */
  async validateMidiInput(midiInputName: string): Promise<boolean> {
    try {
      const inputs = await this.getAvailableMidiInputs();
      return inputs.some((input) => input.name === midiInputName);
    } catch (error) {
      console.error('Failed to validate MIDI input:', error);
      return false;
    }
  }

  /**
   * Get MIDI input info
   */
  async getMidiInputInfo(midiInputName: string): Promise<{
    name: string;
    manufacturer: string;
    state: string;
    connection: string;
  } | null> {
    try {
      const inputs = await this.getAvailableMidiInputs();
      const input = inputs.find((input) => input.name === midiInputName);

      if (!input) {
        return null;
      }

      return {
        name: input.name || 'Unknown',
        manufacturer: input.manufacturer || 'Unknown',
        state: input.state || 'Unknown',
        connection: input.connection || 'Unknown',
      };
    } catch (error) {
      console.error('Failed to get MIDI input info:', error);
      return null;
    }
  }

  /**
   * Test MIDI input connection
   */
  async testMidiInput(midiInputName: string): Promise<{
    success: boolean;
    message: string;
  }> {
    try {
      const isValid = await this.validateMidiInput(midiInputName);

      if (!isValid) {
        return {
          success: false,
          message: `MIDI input "${midiInputName}" not found`,
        };
      }

      const info = await this.getMidiInputInfo(midiInputName);

      if (!info) {
        return {
          success: false,
          message: 'Failed to get MIDI input information',
        };
      }

      return {
        success: true,
        message: `MIDI input "${info.name}" connected successfully (${info.manufacturer})`,
      };
    } catch (error) {
      return {
        success: false,
        message: `MIDI input test failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
}
