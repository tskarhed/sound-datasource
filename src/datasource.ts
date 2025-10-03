import {
  CoreApp,
  DataQueryRequest,
  DataQueryResponse,
  DataSourceApi,
  DataSourceInstanceSettings,
  LegacyMetricFindQueryOptions,
  LoadingState,
  MetricFindValue,
} from '@grafana/data';
import { getTemplateSrv } from '@grafana/runtime';

import { MyQuery, MyDataSourceOptions, DEFAULT_QUERY, InputMode } from './types';
import { merge, Observable, Subject, of, catchError, mergeMap } from 'rxjs';

// Import instrument factory and managers
import { InstrumentFactory } from './instruments/InstrumentFactory';
import { ResourceManager } from './managers/ResourceManager';
import { MicrophoneManager } from './managers/MicrophoneManager';

export class DataSource extends DataSourceApi<MyQuery, MyDataSourceOptions> {
  baseUrl: string;
  private instanceSettings: DataSourceInstanceSettings<MyDataSourceOptions>;

  // Core instances
  private resourceManager: ResourceManager;
  private instrumentFactory: InstrumentFactory;
  private microphoneManager: MicrophoneManager;

  // Track user interaction for audio context
  private userHasInteracted = false;
  private audioContextInitialized = false;
  private lastAudioStartTime = 0;

  constructor(instanceSettings: DataSourceInstanceSettings<MyDataSourceOptions>) {
    super(instanceSettings);
    this.baseUrl = instanceSettings.url!;
    this.instanceSettings = instanceSettings;

    // Initialize core components
    this.resourceManager = new ResourceManager();
    this.instrumentFactory = new InstrumentFactory(this.resourceManager);
    this.microphoneManager = new MicrophoneManager(this.resourceManager);

    // Set up global user interaction listener
    this.setupUserInteractionListener();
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

      return this.createMidiInputStream(target.midiInput, target);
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
      const midiSupported = this.isMidiSupported();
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

  async metricFindQuery(query: any, options?: LegacyMetricFindQueryOptions): Promise<MetricFindValue[]> {
    // Always return MIDI inputs regardless of the query
    // This means QueryVariable will work regardless of what the user types
    if (this.isMidiSupported()) {
      try {
        const access = await navigator.requestMIDIAccess();
        const inputs = Array.from(access.inputs.values());

        const results = inputs.map((input) => ({
          text: input.name || `MIDI Device ${input.id}`,
        }));

        return results;
      } catch (error) {
        console.error('Failed to access MIDI inputs:', error);
        return [];
      }
    }

    return [];
  }

  /**
   * Get the configured input mode for this datasource
   */
  getInputMode(): InputMode {
    return this.instanceSettings.jsonData.inputMode || InputMode.MIDI;
  }

  /**
   * Get the appropriate instrument for a target query
   */
  getInstrumentForTarget(target: MyQuery) {
    return this.instrumentFactory.getInstrumentForTarget(target);
  }

  /**
   * Create a MIDI input stream for a specific target
   */
  private createMidiInputStream(midiInput: string, target: MyQuery): Observable<DataQueryResponse> {
    // Interpolate template variables if present
    const interpolatedMidiInput = getTemplateSrv().replace(midiInput);
    console.log('Creating MIDI input stream for:', interpolatedMidiInput);

    // Get the appropriate instrument for this target
    const instrument = this.instrumentFactory.getInstrumentForTarget(target);
    const dataFrame = instrument.createDataFrame(target);
    const midiMessageStream = new Subject<MIDIMessageEvent>();

    // Create a response subject for publishing initial empty state
    const responseSubject = new Subject<DataQueryResponse>();

    // Set up stream processing
    const midiProcessingStream = midiMessageStream.pipe(
      mergeMap(async (event) => {
        // Ensure instrument is initialized before processing
        if (!instrument.isInitialized()) {
          await instrument.initialize();
        }

        // Delegate data processing to the instrument
        await instrument.processMidiMessageAndPublish(event, dataFrame, target);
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

    // Initialize MIDI input and emit initial empty state
    this.initializeMidiInput(interpolatedMidiInput, midiMessageStream, target, () => {
      // Add an initial empty row to establish the time field
      const initialRow: Record<string, any> = {
        time: Date.now(),
      };

      // Add null values for all other fields
      for (let i = 1; i < dataFrame.fields.length; i++) {
        initialRow[dataFrame.fields[i].name] = null;
      }

      dataFrame.add(initialRow);

      // Emit initial empty response
      responseSubject.next({
        data: [dataFrame],
        state: LoadingState.Done,
      });
    });

    // Merge the initial response with the MIDI processing stream
    return merge(responseSubject.asObservable(), midiProcessingStream);
  }

  /**
   * Initialize MIDI input and set up event handlers
   * @param midiInput - MIDI input name (can include template variables if already interpolated)
   */
  private async initializeMidiInput(
    midiInput: string,
    midiMessageStream: Subject<MIDIMessageEvent>,
    target: MyQuery,
    onInitialized?: () => void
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
      };

      console.log(`MIDI input ${midiInput} initialized successfully`);

      // Call onInitialized callback if provided
      if (onInitialized) {
        onInitialized();
      }
    } catch (error) {
      console.error('Failed to initialize MIDI input:', error);
      midiMessageStream.error(error);
    }
  }

  /**
   * Check if MIDI is supported
   */
  private isMidiSupported(): boolean {
    return 'requestMIDIAccess' in navigator;
  }

  /**
   * Set up global user interaction listener for audio context initialization
   */
  private setupUserInteractionListener(): void {
    // Listen for any user interaction events
    const interactionEvents = ['click', 'keydown', 'touchstart', 'mousedown'];
    const handleInteraction = async () => {
      if (!this.userHasInteracted) {
        this.userHasInteracted = true;
        console.log('User interaction detected - initializing audio context...');

        // Initialize audio context immediately on first interaction
        try {
          const Tone = await import('tone');
          await Tone.start();
          this.audioContextInitialized = true;
          console.log('✅ Audio context initialized successfully');
        } catch (error) {
          console.warn('⚠️ Failed to initialize audio context:', error);
        }

        // Remove listeners after first interaction
        interactionEvents.forEach((event) => {
          document.removeEventListener(event, handleInteraction, { capture: true });
        });
      }
    };

    // Add listeners with capture to catch interactions early
    interactionEvents.forEach((event) => {
      document.addEventListener(event, handleInteraction, { capture: true });
    });
  }

  /**
   * Safely initialize audio context with user interaction check
   */
  async ensureAudioInitialized(): Promise<{ success: boolean; error?: string }> {
    if (!this.userHasInteracted) {
      return {
        success: false,
        error: 'User interaction required to play audio. Please click or press a key on the page first.',
      };
    }

    try {
      if (!this.audioContextInitialized) {
        const Tone = await import('tone');
        await Tone.start();
        this.audioContextInitialized = true;
        this.lastAudioStartTime = Tone.now();
        console.log('Audio context initialized successfully');
      }
      return { success: true };
    } catch (error) {
      console.error('Failed to initialize audio context:', error);
      return {
        success: false,
        error: `Audio initialization failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  /**
   * Get a safe start time for audio scheduling
   */
  getSafeStartTime(): number {
    const Tone = require('tone');
    const currentTime = Tone.now();

    // Ensure start time is always ahead of previous start time
    if (currentTime <= this.lastAudioStartTime) {
      this.lastAudioStartTime += 0.001; // Add 1ms buffer
    } else {
      this.lastAudioStartTime = currentTime;
    }

    return this.lastAudioStartTime;
  }

  /**
   * Check if user has interacted with the page (for audio permission)
   */
  hasUserInteracted(): boolean {
    return this.userHasInteracted;
  }

  /**
   * Dispose method to clean up when datasource is destroyed
   */
  dispose(): void {
    // Clean up streams and connections
    this.resourceManager.cleanup();

    // Dispose audio objects
    this.resourceManager.disposeAudioObjects();

    // Dispose instruments
    this.instrumentFactory.dispose();
  }
}
