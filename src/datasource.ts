import {
  CoreApp,
  DataQueryRequest,
  DataQueryResponse,
  DataSourceApi,
  DataSourceInstanceSettings,
  CircularDataFrame,
  LoadingState,
  FieldType,
} from '@grafana/data';

import { MyQuery, MyDataSourceOptions, DEFAULT_QUERY, InputMode, MicrophoneSettings } from './types';
import { merge, Observable, Subject, map, of, catchError } from 'rxjs';
import * as Tone from 'tone';

interface PolyphonicDataFields {
  time: number;
  [key: string]: number | null;
}

const MIDI_FIELDS_START_INDEX = 21; // A0
const MIDI_FIELDS_END_INDEX = 108; // C8

// E-kit drum mapping - Based on YOUR actual MIDI notes
const DRUM_MAPPING: Record<number, string> = {
  // Your actual e-kit MIDI notes
  26: 'Hi Hat', // Hi Hat edge (your e-kit)
  44: 'Hi Hat', // Hi Hat pedal (your e-kit)
  46: 'Hi Hat', // Open Hi Hat (standard GM)
  55: 'Crash', // Crash (your e-kit)

  // Standard GM that might still work
  36: 'Kick', // C1 - Bass Drum 1
  38: 'Snare', // D1 - Acoustic Snare
  41: 'Floor Tom', // F1 - Low Floor Tom
  42: 'Hi Hat', // F#1 - Closed Hi-Hat
  43: 'Floor Tom', // G1 - High Floor Tom (map to Floor Tom)
  45: 'Tom', // A1 - Low Tom
  47: 'Tom', // B1 - Low-Mid Tom (map to Tom)
  48: 'Tom', // C2 - Hi-Mid Tom (map to Tom)
  49: 'Crash', // C#2 - Crash Cymbal 1
  50: 'Tom', // D2 - High Tom (map to Tom)
  51: 'Ride', // D#2 - Ride Cymbal 1
  57: 'Crash', // A2 - Crash Cymbal 2 (map to Crash)
};

export class DataSource extends DataSourceApi<MyQuery, MyDataSourceOptions> {
  baseUrl: string;
  private piano: Tone.Sampler | null = null;
  private drumkit: Tone.Sampler | null = null;
  private isAudioInitialized = false;
  // Add tracking for active streams and connections
  private activeMidiInputs: Map<string, MIDIInput> = new Map();
  private activeMicrophoneStreams: Set<Tone.UserMedia> = new Set();
  private activeIntervals: Set<NodeJS.Timeout> = new Set();

  constructor(instanceSettings: DataSourceInstanceSettings<MyDataSourceOptions>) {
    super(instanceSettings);
    this.baseUrl = instanceSettings.url!;
    this.initializePiano();
    this.initializeDrumkit();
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
    console.log('Querying with options:', options);

    // Clean up any existing streams before creating new ones
    this.cleanup();

    // Create a separate CircularDataFrame for each target
    const tragetDataStreams = options.targets.map((target) => {
      console.log('Creating target data stream for:', target);

      if (target.inputMode === InputMode.Microphone) {
        return this.createMicrophoneStream(target.microphoneSettings);
      }

      if (!target.midiInput) {
        throw new Error('MIDI input is required');
      }

      return this.createMidiInputStream(target.midiInput, target);
    });

    console.log(tragetDataStreams);

    // Create an observable that emits DataQueryResponse for each MIDI message
    return merge(...tragetDataStreams);
  }

  private createMidiInputStream(midiInput: string, target: MyQuery): Observable<DataQueryResponse> {
    console.log('Creating MIDI input stream for:', midiInput);

    const dataFrame = new CircularDataFrame({
      capacity: 1000,
    });

    dataFrame.name = midiInput;
    dataFrame.addField({ name: 'time', type: FieldType.time, config: {} });

    if (target.inputMode === InputMode.Drum) {
      // All 7 e-kit drums
      const drumOrder = ['Crash', 'Ride', 'Hi Hat', 'Tom', 'Floor Tom', 'Snare', 'Kick'];

      for (const instrumentName of drumOrder) {
        dataFrame.addField({ name: instrumentName, type: FieldType.number });
      }
    } else {
      // For piano, use note names as before
      for (
        let i = target.fieldRange?.[1] || MIDI_FIELDS_END_INDEX;
        i >= (target.fieldRange?.[0] || MIDI_FIELDS_START_INDEX);
        i--
      ) {
        dataFrame.addField({ name: this.midiNoteToNoteName(i), type: FieldType.number });
      }
    }

    const midiMessageStream = new Subject<MIDIMessageEvent>();

    navigator
      .requestMIDIAccess()
      .then((access) => {
        const inputs = Array.from(access.inputs.values());
        const midiInputObject = inputs.find((input) => input.name === midiInput);
        if (!midiInputObject) {
          midiMessageStream.error(new Error(`MIDI input with name ${midiInput} not found`));
          return;
        }

        // Track the MIDI input for cleanup
        this.activeMidiInputs.set(midiInput, midiInputObject);

        midiInputObject.onmidimessage = (event) => {
          console.log('MIDI message received:', event);
          // Unify these. One is for Grafana display, another is for playing the sound
          midiMessageStream.next(event);
          this.handleMidiMessage(event, target);
        };
      })
      .catch((error) => {
        console.error('Failed to initialize MIDI input:', error);
      });

    return midiMessageStream.pipe(
      map((event) => {
        this.addPolyphonicFields(dataFrame, event, target);
        return {
          data: [dataFrame],
          state: LoadingState.Streaming,
        };
      }),
      catchError((error) => {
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

  private createMicrophoneStream(microphoneSettings?: MicrophoneSettings): Observable<DataQueryResponse> {
    const dataFrame = new CircularDataFrame({
      capacity: 1000,
    });

    const microphoneStream = new Subject<DataQueryResponse>();

    dataFrame.addField({ name: 'time', type: FieldType.time, config: {} });
    //dataFrame.addField({ name: 'level', type: FieldType.number, config: {} });

    // Initialize audio context if needed
    if (!this.isAudioInitialized) {
      Tone.start()
        .then(() => {
          this.isAudioInitialized = true;
          console.log('Audio context initialized for microphone');
        })
        .catch((error) => {
          microphoneStream.error(error);
        });
    }

    const meter = new Tone.Meter();
    const mic = new Tone.UserMedia();
    const fft = new Tone.FFT(microphoneSettings?.fftSize || 128); // Increased FFT size for better frequency resolution

    // Track the microphone stream for cleanup
    this.activeMicrophoneStreams.add(mic);

    // Connect microphone to both meter and FFT
    mic.connect(meter);
    mic.connect(fft);

    // Request microphone access and start streaming
    mic
      .open()
      .then(() => {
        console.log('Microphone opened successfully');

        // Set up interval to collect data
        const interval = setInterval(() => {
          try {
            const fftValues = fft.getValue();
            //const level = meter.getValue();

            console.log('FFT values length:', fftValues.length);
            //console.log('Audio level:', level);

            // Create data row
            const row: Record<string, number> = {
              time: Date.now(),
            };

            // Linear frequency bins (original behavior)
            this.addLinearFrequencyBins(
              dataFrame,
              fft,
              fftValues,
              row,
              microphoneSettings?.minFrequency || 100,
              microphoneSettings?.maxFrequency || 8000
            );

            dataFrame.add(row);

            microphoneStream.next({
              data: [dataFrame],
              state: LoadingState.Streaming,
            });
          } catch (error) {
            microphoneStream.error(error);
          }
        }, 300);

        // Track the interval for cleanup
        this.activeIntervals.add(interval);

        // Clean up interval when stream is unsubscribed
        microphoneStream.subscribe({
          complete: () => {
            clearInterval(interval);
            this.activeIntervals.delete(interval);
            mic.close();
            this.activeMicrophoneStreams.delete(mic);
          },
        });
      })
      .catch((error) => {
        // Emit error state
        microphoneStream.error(error);
      });

    return microphoneStream.asObservable().pipe(
      catchError((error) => {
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

  private addPolyphonicFields(
    dataFrame: CircularDataFrame<PolyphonicDataFields>,
    midiMessage: MIDIMessageEvent,
    target?: MyQuery
  ) {
    if (!midiMessage.data) {
      dataFrame.add({ time: Date.now() });
      return;
    }

    const [status, note, velocity] = midiMessage.data;

    const messageType = status & 0xf0;

    if (target?.inputMode === InputMode.Drum) {
      // For drum mode, only process notes that are mapped to drums
      let drumNote = note;

      // If it's not already a drum note, map it from piano
      if (!this.isDrumNoteMapped(note)) {
        drumNote = this.mapPianoToDrum(note);
      }

      // Only add data if the final note is a mapped drum
      const instrumentName = this.getDrumInstrumentName(drumNote);
      if (instrumentName) {
        dataFrame.add({ time: Date.now(), [instrumentName]: messageType === 0x80 || velocity === 0 ? null : velocity });
      } else {
        // Add empty row for unmapped notes
        dataFrame.add({ time: Date.now() });
      }
    } else {
      // For piano mode, use note names as before
      const noteName = this.midiNoteToNoteName(note);
      dataFrame.add({ time: Date.now(), [noteName]: messageType === 0x80 || velocity === 0 ? null : velocity });
    }
  }

  /**
   * Add linear frequency bins (original behavior)
   */
  private addLinearFrequencyBins(
    dataFrame: CircularDataFrame,
    fft: Tone.FFT,
    fftValues: Float32Array,
    row: Record<string, number>,
    minFrequency: number,
    maxFrequency: number
  ) {
    // Add frequency bins as fields if they don't exist
    for (let i = 0; i < fftValues.length; i++) {
      const frequency = fft.getFrequencyOfIndex(i);
      if (frequency < minFrequency || frequency > maxFrequency) {
        continue;
      }

      const fieldName = `${Math.round(frequency)}Hz`;

      if (!dataFrame.fields.find((field) => field.name === fieldName)) {
        dataFrame.addField({ name: fieldName, type: FieldType.number });
      }

      // Use dB values, but handle -Infinity by converting to a reasonable minimum
      const dbValue = fftValues[i];
      row[fieldName] = dbValue === -Infinity ? -200 : dbValue;
    }
  }

  /**
   * Add logarithmic frequency bins for better low-frequency resolution
   */
  // private addLogarithmicFrequencyBins(
  //   dataFrame: CircularDataFrame,
  //   fft: Tone.FFT,
  //   fftValues: Float32Array,
  //   row: Record<string, number>
  // ) {
  //   // Define logarithmic frequency ranges
  //   // This creates bins that are wider at higher frequencies and narrower at lower frequencies
  //   const minFreq = 100; // Hz
  //   const maxFreq = 8000; // Hz
  //   const numBins = 128; // Number of logarithmic bins (similar to 1/3 octave bands)

  //   // Calculate logarithmic frequency bins
  //   const logMin = Math.log(minFreq);
  //   const logMax = Math.log(maxFreq);
  //   const logStep = (logMax - logMin) / numBins;

  //   // Initialize bin arrays
  //   const binFrequencies: number[] = [];
  //   const binValues: number[] = [];

  //   // Create frequency boundaries for each bin
  //   for (let i = 0; i <= numBins; i++) {
  //     binFrequencies.push(Math.exp(logMin + i * logStep));
  //   }

  //   // Initialize bin values
  //   for (let i = 0; i < numBins; i++) {
  //     binValues[i] = -Infinity;
  //   }

  //   // Map FFT values to logarithmic bins
  //   for (let i = 0; i < fftValues.length; i++) {
  //     const frequency = fft.getFrequencyOfIndex(i);
  //     const dbValue = fftValues[i];

  //     // Find which bin this frequency belongs to
  //     for (let binIndex = 0; binIndex < numBins; binIndex++) {
  //       if (frequency >= binFrequencies[binIndex] && frequency < binFrequencies[binIndex + 1]) {
  //         // Use the maximum value in each bin (peak hold)
  //         if (dbValue > binValues[binIndex]) {
  //           binValues[binIndex] = dbValue;
  //         }
  //         break;
  //       }
  //     }
  //   }

  //   // Add logarithmic bins as fields and populate row data
  //   for (let i = 0; i < numBins; i++) {
  //     const centerFreq = Math.sqrt(binFrequencies[i] * binFrequencies[i + 1]);
  //     const fieldName = `${Math.round(centerFreq)}Hz`;

  //     if (!dataFrame.fields.find((field) => field.name === fieldName)) {
  //       dataFrame.addField({ name: fieldName, type: FieldType.number });
  //     }

  //     // Handle -Infinity values
  //     row[fieldName] = binValues[i] === -Infinity ? -200 : binValues[i];
  //   }
  // }

  handleMidiMessage(event: MIDIMessageEvent, target?: MyQuery) {
    console.log(event);

    if (!event.data || event.data.length < 3) {
      return;
    }

    const [status, note, velocity] = event.data;
    const messageType = status & 0xf0;
    const isDrumMode = target?.inputMode === InputMode.Drum;

    // Basic debugging
    console.warn(`MIDI: Note=${note}, Velocity=${velocity}, DrumMode=${isDrumMode}`);

    if (messageType === 0x90 || messageType === 0x80) {
      const isNoteOn = messageType === 0x90;

      if (isDrumMode) {
        // Drum mode: only trigger on note-on with velocity
        if (isNoteOn && velocity > 0) {
          // Check if this note is in our drum mapping
          const isDrumNote = this.isDrumNoteMapped(note);
          const drumNote = isDrumNote ? note : this.mapPianoToDrum(note);

          console.warn(`🥁 INPUT: MIDI ${note} ${isDrumNote ? '(drum)' : '(piano)'} -> OUTPUT: MIDI ${drumNote}`);
          this.playDrumSound(drumNote, velocity);
        }
      } else {
        // Piano mode: handle both note-on and note-off
        this.playMidiNote(note, velocity, isNoteOn);
      }
    }
  }

  // async request(url: string, params?: string) {
  //   const response = getBackendSrv().fetch<DataSourceResponse>({
  //     url: `${this.baseUrl}${url}${params?.length ? `?${params}` : ''}`,
  //   });
  //   return lastValueFrom(response);
  // }

  /**
   * Checks whether we can connect to the API.
   */

  async testDatasource() {
    return {
      status: 'success',
      message: 'MIDI datasource connected successfully!',
    };
  }

  /**
   * Initialize the piano sampler with high-quality samples
   */
  private initializePiano() {
    this.piano = new Tone.Sampler({
      urls: {
        A0: 'A0.mp3',
        C1: 'C1.mp3',
        'D#1': 'Ds1.mp3',
        'F#1': 'Fs1.mp3',
        A1: 'A1.mp3',
        C2: 'C2.mp3',
        'D#2': 'Ds2.mp3',
        'F#2': 'Fs2.mp3',
        A2: 'A2.mp3',
        C3: 'C3.mp3',
        'D#3': 'Ds3.mp3',
        'F#3': 'Fs3.mp3',
        A3: 'A3.mp3',
        C4: 'C4.mp3',
        'D#4': 'Ds4.mp3',
        'F#4': 'Fs4.mp3',
        A4: 'A4.mp3',
        C5: 'C5.mp3',
        'D#5': 'Ds5.mp3',
        'F#5': 'Fs5.mp3',
        A5: 'A5.mp3',
        C6: 'C6.mp3',
        'D#6': 'Ds6.mp3',
        'F#6': 'Fs6.mp3',
        A6: 'A6.mp3',
        C7: 'C7.mp3',
        'D#7': 'Ds7.mp3',
        'F#7': 'Fs7.mp3',
        A7: 'A7.mp3',
        C8: 'C8.mp3',
      },
      release: 1,
      baseUrl: 'https://tonejs.github.io/audio/salamander/',
    }).toDestination();
  }

  /**
   * Initialize the drumkit - Standard GM mapping
   */
  private initializeDrumkit() {
    this.drumkit = new Tone.Sampler({
      urls: {
        C1: 'kick.wav', // 36 - Kick
        D1: 'snare.wav', // 38 - Snare
        F1: 'floor_tom.wav', // 41 - Floor Tom
        'F#1': 'hihat_closed.wav', // 42 - Closed Hi-Hat
        G1: 'floor_tom.wav', // 43 - High Floor Tom -> Floor Tom
        A1: 'tom.wav', // 45 - Tom
        'A#1': 'hihat_closed.wav', // 46 - Open Hi-Hat -> Hi Hat
        B1: 'tom.wav', // 47 - Low-Mid Tom -> Tom
        C2: 'tom.wav', // 48 - Hi-Mid Tom -> Tom
        'C#2': 'crash.wav', // 49 - Crash
        D2: 'tom.wav', // 50 - High Tom -> Tom
        'D#2': 'ride.wav', // 51 - Ride
        A2: 'crash.wav', // 57 - Crash Cymbal 2 -> Crash

        // Your actual e-kit MIDI notes
        'D#0': 'hihat_closed.wav', // 26 - Hi Hat edge (your e-kit)
        'G#1': 'hihat_closed.wav', // 44 - Hi Hat pedal (your e-kit)
        G2: 'crash.wav', // 55 - Crash (your e-kit)
      },
      attack: 0,
      release: 1.5,
      baseUrl: 'public/plugins/grafana-midi-datasource/static/samples/',
      onload: () => {
        console.warn('🥁 DRUMKIT LOADED: Your e-kit + standard GM mapping');
      },
      onerror: (error) => {
        console.warn('🥁 DRUMKIT LOAD ERROR:', error);
      },
    }).toDestination();
  }

  /**
   * Convert MIDI note number to note name with octave
   * MIDI note 60 = C4 (middle C), MIDI note 36 = C1
   */
  private midiNoteToNoteName(midiNote: number): string {
    const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const octave = Math.floor(midiNote / 12) - 2; // MIDI note 12 = C0, so subtract 2 to get proper octave
    const noteIndex = midiNote % 12;
    return noteNames[noteIndex] + octave;
  }

  /**
   * Map piano keys to drum sounds using Roland TD-07 compatible GM mapping
   * Maps to C1-B2 range (MIDI 36-59) for full drum kit coverage
   */
  private mapPianoToDrum(pianoNote: number): number {
    // Get the note within an octave (0-11)
    const noteInOctave = pianoNote % 12;

    // Map piano notes to specific drum instruments based on note patterns
    // This gives more predictable and musical mapping
    switch (noteInOctave) {
      case 0: // C
      case 1: // C#
        return 36; // Kick

      case 2: // D
      case 3: // D#
        return 38; // Snare

      case 4: // E
      case 5: // F
        return 42; // Hi Hat (improved mapping - more notes go to hi-hat)

      case 6: // F#
      case 7: // G
        return 45; // Tom

      case 8: // G#
        return 41; // Floor Tom

      case 9: // A
        return 51; // Ride

      case 10: // A#
      case 11: // B
        return 49; // Crash

      default:
        return 42; // Default to Hi Hat for better detection
    }
  }

  /**
   * Play a MIDI note using the piano sampler
   */
  private async playMidiNote(midiNote: number, velocity: number, isNoteOn: boolean) {
    if (!this.piano) {
      return;
    }

    if (!this.isAudioInitialized) {
      try {
        if (Tone.context.state !== 'running') {
          await Tone.start();
        }
        this.isAudioInitialized = true;
      } catch (error) {
        return;
      }
    }

    const noteName = this.midiNoteToNoteName(midiNote);
    const normalizedVelocity = velocity / 127;

    if (isNoteOn && velocity > 0) {
      this.piano.triggerAttack(noteName, undefined, normalizedVelocity);
    } else {
      this.piano.triggerRelease(noteName);
    }
  }

  /**
   * Play a drum sound using the sampled drum kit
   */
  private async playDrumSound(midiNote: number, velocity: number) {
    console.warn(`🥁 DRUM PLAY: MIDI note ${midiNote}, velocity ${velocity}`);

    if (!this.drumkit || velocity === 0) {
      console.warn(`🥁 DRUM BLOCKED: drumkit=${!!this.drumkit}, velocity=${velocity}`);
      return;
    }

    if (!this.isAudioInitialized) {
      try {
        if (Tone.context.state !== 'running') {
          await Tone.start();
        }
        this.isAudioInitialized = true;
      } catch (error) {
        console.warn(`🥁 DRUM AUDIO INIT FAILED:`, error);
        return;
      }
    }

    const noteName = this.midiNoteToNoteName(midiNote);
    const normalizedVelocity = velocity / 127;

    console.warn(`🥁 DRUM TRIGGER: ${noteName} (MIDI ${midiNote}) with velocity ${normalizedVelocity}`);

    try {
      await Tone.loaded();
      this.drumkit.triggerAttackRelease(noteName, '8n', undefined, normalizedVelocity);
      console.warn(`🥁 DRUM SUCCESS: Played ${noteName}`);
    } catch (error) {
      console.warn(`🥁 DRUM FAILED: ${noteName} - ${error}`);
      // Fallback to kick drum
      try {
        this.drumkit.triggerAttackRelease('C1', '8n', undefined, normalizedVelocity);
        console.warn(`🥁 DRUM FALLBACK: Used C1 kick instead`);
      } catch (fallbackError) {
        console.warn(`🥁 DRUM FALLBACK FAILED:`, fallbackError);
      }
    }
  }

  /**
   * Get the instrument name for a drum MIDI note
   */
  private getDrumInstrumentName(midiNote: number): string | null {
    return DRUM_MAPPING[midiNote] || null;
  }

  /**
   * Check if a MIDI note is mapped to a drum instrument
   */
  private isDrumNoteMapped(midiNote: number): boolean {
    return midiNote in DRUM_MAPPING;
  }

  /**
   * Clean up all active streams and connections when switching input modes
   */
  private cleanup(): void {
    // Clean up MIDI inputs
    this.activeMidiInputs.forEach((input, name) => {
      if (input.onmidimessage) {
        input.onmidimessage = null;
      }
    });
    this.activeMidiInputs.clear();

    // Clean up microphone streams
    this.activeMicrophoneStreams.forEach((mic) => {
      try {
        mic.close();
        mic.dispose();
      } catch (error) {
        console.warn('Error closing microphone stream:', error);
      }
    });
    this.activeMicrophoneStreams.clear();

    // Clean up intervals
    this.activeIntervals.forEach((interval) => {
      clearInterval(interval);
    });
    this.activeIntervals.clear();

    // Stop all currently playing sounds
    if (this.piano) {
      this.piano.releaseAll();
    }
    if (this.drumkit) {
      this.drumkit.releaseAll();
    }
  }

  /**
   * Dispose method to clean up when datasource is destroyed
   */
  dispose(): void {
    this.cleanup();

    // Dispose of Tone.js objects
    if (this.piano) {
      this.piano.dispose();
      this.piano = null;
    }
    if (this.drumkit) {
      this.drumkit.dispose();
      this.drumkit = null;
    }
  }
}
