import { Observable, Subject, of, catchError } from 'rxjs';
import { DataQueryResponse, LoadingState, CircularDataFrame, FieldType } from '@grafana/data';
import * as Tone from 'tone';
import { MicrophoneSettings } from '../types';
import { ResourceManager } from './ResourceManager';
import { AUDIO_CONSTANTS, FREQUENCY_RANGES } from '../utils/constants';

/**
 * Manages microphone input handling and audio analysis
 * Separates microphone input logic from the main DataSource class
 */
export class MicrophoneManager {
  private resourceManager: ResourceManager;
  private audioInitialized = false;

  constructor(resourceManager: ResourceManager) {
    this.resourceManager = resourceManager;
  }

  /**
   * Create a microphone stream for audio analysis
   */
  createMicrophoneStream(microphoneSettings?: MicrophoneSettings): Observable<DataQueryResponse> {
    console.log('Creating microphone stream with settings:', microphoneSettings);

    const dataFrame = this.createMicrophoneDataFrame();
    const microphoneStream = new Subject<DataQueryResponse>();

    this.initializeMicrophoneStream(dataFrame, microphoneStream, microphoneSettings);

    return microphoneStream.asObservable().pipe(
      catchError((error) => {
        console.error('Microphone stream error:', error);
        return of({
          data: [dataFrame],
          state: LoadingState.Error,
          error: {
            message: `Failed to access microphone: ${error.message}`,
            status: 400,
          },
        });
      })
    );
  }

  /**
   * Initialize microphone stream and set up audio analysis
   */
  private async initializeMicrophoneStream(
    dataFrame: any, // CircularDataFrame
    microphoneStream: Subject<DataQueryResponse>,
    microphoneSettings?: MicrophoneSettings
  ): Promise<void> {
    try {
      // Initialize audio context if needed
      await this.ensureAudioInitialized();

      // Create audio analysis components
      const meter = new Tone.Meter();
      const mic = new Tone.UserMedia();
      const fft = new Tone.FFT(microphoneSettings?.fftSize || AUDIO_CONSTANTS.DEFAULT_FFT_SIZE);

      // Track resources for cleanup
      this.resourceManager.registerMicrophoneStream(mic);

      // Connect microphone to analysis components
      mic.connect(meter);
      mic.connect(fft);

      // Request microphone access and start streaming
      await mic.open();
      console.log('Microphone opened successfully');

      // Set up data collection interval
      const interval = setInterval(() => {
        try {
          this.collectMicrophoneData(dataFrame, fft, microphoneSettings);

          microphoneStream.next({
            data: [dataFrame],
            state: LoadingState.Streaming,
          });
        } catch (error) {
          console.error('Error collecting microphone data:', error);
          microphoneStream.error(error);
        }
      }, AUDIO_CONSTANTS.MICROPHONE_INTERVAL);

      // Track interval for cleanup
      this.resourceManager.registerInterval(interval);

      // Set up cleanup when stream is unsubscribed
      microphoneStream.subscribe({
        complete: () => {
          this.cleanupMicrophoneStream(mic, interval);
        },
      });
    } catch (error) {
      console.error('Failed to initialize microphone stream:', error);
      microphoneStream.error(error);
    }
  }

  /**
   * Collect microphone data and add to data frame
   */
  private collectMicrophoneData(
    dataFrame: any, // CircularDataFrame
    fft: Tone.FFT,
    microphoneSettings?: MicrophoneSettings
  ): void {
    const fftValues = fft.getValue();
    console.log('FFT values length:', fftValues.length);

    // Create data row
    const row: Record<string, number> = {
      time: Date.now(),
    };

    // Add frequency bins
    this.addLinearFrequencyBins(
      dataFrame,
      fft,
      fftValues,
      row,
      microphoneSettings?.minFrequency || FREQUENCY_RANGES.MIN_DEFAULT,
      microphoneSettings?.maxFrequency || FREQUENCY_RANGES.MAX_DEFAULT
    );

    dataFrame.add(row);
  }

  /**
   * Create a data frame for microphone input
   */
  private createMicrophoneDataFrame(): CircularDataFrame {
    const dataFrame = new CircularDataFrame({
      capacity: AUDIO_CONSTANTS.DEFAULT_CAPACITY,
    });

    dataFrame.name = 'Microphone Input';
    dataFrame.addField({ name: 'time', type: FieldType.time, config: {} });

    return dataFrame;
  }

  /**
   * Add linear frequency bins to microphone data frame
   */
  private addLinearFrequencyBins(
    dataFrame: CircularDataFrame,
    fft: any, // Tone.FFT
    fftValues: Float32Array,
    row: Record<string, number>,
    minFrequency: number = FREQUENCY_RANGES.MIN_DEFAULT,
    maxFrequency: number = FREQUENCY_RANGES.MAX_DEFAULT
  ): void {
    for (let i = 0; i < fftValues.length; i++) {
      const frequency = fft.getFrequencyOfIndex(i);
      if (frequency < minFrequency || frequency > maxFrequency) {
        continue;
      }

      const fieldName = `${Math.round(frequency)}Hz`;

      // Add field if it doesn't exist
      if (!dataFrame.fields.find((field) => field.name === fieldName)) {
        dataFrame.addField({ name: fieldName, type: FieldType.number });
      }

      // Handle -Infinity values
      const dbValue = fftValues[i];
      row[fieldName] = dbValue === -Infinity ? AUDIO_CONSTANTS.MIN_DB_VALUE : dbValue;
    }
  }

  /**
   * Clean up microphone stream resources
   */
  private cleanupMicrophoneStream(mic: Tone.UserMedia, interval: NodeJS.Timeout): void {
    try {
      clearInterval(interval);
      this.resourceManager.unregisterInterval(interval);

      mic.close();
      this.resourceManager.unregisterMicrophoneStream(mic);

      console.log('Microphone stream cleaned up successfully');
    } catch (error) {
      console.warn('Error cleaning up microphone stream:', error);
    }
  }

  /**
   * Ensure audio context is initialized
   */
  private async ensureAudioInitialized(): Promise<void> {
    if (!this.audioInitialized) {
      try {
        await Tone.start();
        this.audioInitialized = true;
        console.log('Audio context initialized for microphone');
      } catch (error) {
        console.error('Failed to initialize audio context:', error);
        throw error;
      }
    }
  }

  /**
   * Test microphone access
   */
  async testMicrophoneAccess(): Promise<{
    success: boolean;
    message: string;
  }> {
    try {
      // Check if getUserMedia is supported
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return {
          success: false,
          message: 'Microphone access not supported in this browser',
        };
      }

      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Stop the stream immediately
      stream.getTracks().forEach((track) => track.stop());

      return {
        success: true,
        message: 'Microphone access granted successfully',
      };
    } catch (error) {
      let message = 'Microphone access failed';

      if (error instanceof Error) {
        if (error.name === 'NotAllowedError') {
          message = 'Microphone access denied by user';
        } else if (error.name === 'NotFoundError') {
          message = 'No microphone found';
        } else if (error.name === 'NotSupportedError') {
          message = 'Microphone not supported';
        } else if (error.name === 'NotReadableError') {
          message = 'Microphone is being used by another application';
        }
      }

      return {
        success: false,
        message: `${message}: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  /**
   * Get microphone device information
   */
  async getMicrophoneDevices(): Promise<MediaDeviceInfo[]> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((device) => device.kind === 'audioinput');
    } catch (error) {
      console.error('Failed to get microphone devices:', error);
      return [];
    }
  }

  /**
   * Validate microphone settings
   */
  validateMicrophoneSettings(settings: MicrophoneSettings): {
    valid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    if (settings.fftSize && (settings.fftSize < 32 || settings.fftSize > 2048)) {
      errors.push('FFT size must be between 32 and 2048');
    }

    if (settings.minFrequency && settings.minFrequency < FREQUENCY_RANGES.MIN_ABSOLUTE) {
      errors.push(`Minimum frequency must be at least ${FREQUENCY_RANGES.MIN_ABSOLUTE}Hz`);
    }

    if (settings.maxFrequency && settings.maxFrequency > FREQUENCY_RANGES.MAX_ABSOLUTE) {
      errors.push(`Maximum frequency must be at most ${FREQUENCY_RANGES.MAX_ABSOLUTE}Hz`);
    }

    if (settings.minFrequency && settings.maxFrequency && settings.minFrequency >= settings.maxFrequency) {
      errors.push('Minimum frequency must be less than maximum frequency');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Get default microphone settings
   */
  getDefaultMicrophoneSettings(): MicrophoneSettings {
    return {
      fftSize: AUDIO_CONSTANTS.DEFAULT_FFT_SIZE,
      minFrequency: FREQUENCY_RANGES.MIN_DEFAULT,
      maxFrequency: FREQUENCY_RANGES.MAX_DEFAULT,
    };
  }

  /**
   * Check if microphone is supported
   */
  isMicrophoneSupported(): boolean {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  /**
   * Get audio initialization status
   */
  isAudioInitialized(): boolean {
    return this.audioInitialized;
  }
}
