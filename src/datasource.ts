import { CoreApp, DataQueryRequest, DataQueryResponse, DataSourceApi, DataSourceInstanceSettings } from '@grafana/data';

import { MyQuery, MyDataSourceOptions, DEFAULT_QUERY, InputMode } from './types';
import { merge, Observable } from 'rxjs';

// Import the new manager classes
import { ResourceManager } from './managers/ResourceManager';
import { DataProcessor } from './processors/DataProcessor';
import { AudioPlaybackManager } from './managers/AudioPlaybackManager';
import { MidiInputManager } from './managers/MidiInputManager';
import { MicrophoneManager } from './managers/MicrophoneManager';

export class DataSource extends DataSourceApi<MyQuery, MyDataSourceOptions> {
  baseUrl: string;
  private instanceSettings: DataSourceInstanceSettings<MyDataSourceOptions>;

  // Manager instances
  private resourceManager: ResourceManager;
  private dataProcessor: DataProcessor;
  private audioPlaybackManager: AudioPlaybackManager;
  private midiInputManager: MidiInputManager;
  private microphoneManager: MicrophoneManager;

  constructor(instanceSettings: DataSourceInstanceSettings<MyDataSourceOptions>) {
    super(instanceSettings);
    this.baseUrl = instanceSettings.url!;
    this.instanceSettings = instanceSettings;

    // Initialize managers
    this.resourceManager = new ResourceManager();
    this.dataProcessor = new DataProcessor();
    this.audioPlaybackManager = new AudioPlaybackManager(this.resourceManager);
    this.midiInputManager = new MidiInputManager(this.dataProcessor, this.audioPlaybackManager, this.resourceManager);
    this.microphoneManager = new MicrophoneManager(this.dataProcessor, this.resourceManager);
  }

  getDefaultQuery(_: CoreApp): Partial<MyQuery> {
    return DEFAULT_QUERY;
  }

  filterQuery(query: MyQuery): boolean {
    // Allow queries to execute even without queryText
    // You can add more specific filtering logic here if needed
    return true;
  }

  query(options: DataQueryRequest<MyQuery>): Observable<DataQueryResponse> {
    // Clean up any existing streams before creating new ones
    this.resourceManager.cleanup();

    // Create a separate data stream for each target
    const targetDataStreams = options.targets.map((target) => {
      // Use datasource-level input mode if target doesn't specify one
      const inputMode = target.inputMode || this.instanceSettings.jsonData.inputMode || InputMode.MIDI;

      if (inputMode === InputMode.Microphone) {
        return this.microphoneManager.createMicrophoneStream(target.microphoneSettings);
      }

      if (!target.midiInput) {
        throw new Error('MIDI input is required for MIDI mode');
      }

      return this.midiInputManager.createMidiInputStream(target.midiInput, target);
    });

    // Create an observable that emits DataQueryResponse for each message
    return merge(...targetDataStreams);
  }

  /**
   * Checks whether we can connect to the API.
   */

  async testDatasource() {
    try {
      // Test MIDI support
      const midiSupported = this.midiInputManager.isMidiSupported();
      const microphoneSupported = this.microphoneManager.isMicrophoneSupported();

      let message = 'MIDI datasource connected successfully!';
      const details: string[] = [];

      if (midiSupported) {
        details.push('MIDI support: Available');
      } else {
        details.push('MIDI support: Not available');
      }

      if (microphoneSupported) {
        details.push('Microphone support: Available');
      } else {
        details.push('Microphone support: Not available');
      }

      if (details.length > 0) {
        message += ` (${details.join(', ')})`;
      }

      return {
        status: 'success',
        message,
      };
    } catch (error) {
      return {
        status: 'error',
        message: `Datasource test failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  /**
   * Get the configured input mode for this datasource
   */
  getInputMode(): InputMode {
    return this.instanceSettings.jsonData.inputMode || InputMode.MIDI;
  }

  /**
   * Dispose method to clean up when datasource is destroyed
   */
  dispose(): void {
    // Clean up streams and connections
    this.resourceManager.cleanup();

    // Dispose audio objects
    this.resourceManager.disposeAudioObjects();
  }
}
