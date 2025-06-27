import {
  CoreApp,
  DataQueryRequest,
  DataQueryResponse,
  DataSourceApi,
  DataSourceInstanceSettings,
  CircularDataFrame,
  LoadingState,
  FieldType,
  StreamingDataFrame,
} from '@grafana/data';

import { MyQuery, MyDataSourceOptions, DEFAULT_QUERY } from './types';
import { merge, Observable, Subject, map, interval } from 'rxjs';
import * as Tone from 'tone';

interface PolyphonicDataFields {
  time: number;
  [key: string]: number | null;
}

const MIDI_FIELDS_START_INDEX = 21; // A0
const MIDI_FIELDS_END_INDEX = 108; // C8

export class DataSource extends DataSourceApi<MyQuery, MyDataSourceOptions> {
  baseUrl: string;
  private piano: Tone.Sampler | null = null;
  private isAudioInitialized = false;

  constructor(instanceSettings: DataSourceInstanceSettings<MyDataSourceOptions>) {
    super(instanceSettings);
    this.baseUrl = instanceSettings.url!;
    this.initializePiano();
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
    // Create a separate CircularDataFrame for each target
    const targetDataFrames = options.targets.map((target, index) => {
      const midiMessageStream = new Subject<MIDIMessageEvent>();
      const circularDataFrame = new CircularDataFrame({
        capacity: 1000,
      });
      // Set the name for the dataframe
      circularDataFrame.name = target.midiInput?.name || `Target ${index + 1}`;

      // Subscribe to MIDI updates
      if (target.midiInput) {
        const midiInput = target.midiInput;
        midiInput.onmidimessage = (event) => {
          this.handleMidiMessage(event); // Keep here to play around for now
          midiMessageStream.next(event);
        };
      }

      // Add fields to the dataframe
      circularDataFrame.addField({ name: 'time', type: FieldType.time, config: {} });

      for (let i = MIDI_FIELDS_START_INDEX; i <= MIDI_FIELDS_END_INDEX; i++) {
        circularDataFrame.addField({ name: this.midiNoteToNoteName(i), type: FieldType.number });
      }

      return {
        dataFrame: circularDataFrame,
        midiMessageStream: midiMessageStream,
      };
    });

    // Create an observable that emits DataQueryResponse for each MIDI message
    return merge(
      ...targetDataFrames.map(({ midiMessageStream, dataFrame }) => {
        return midiMessageStream.pipe(
          // Transform MIDI messages into DataQueryResponse
          map((event) => {
            // Add data to the dataframe
            // Get the note name from the event
            // Add a null value to the dataframe

            this.addPolyphonicFields(dataFrame, event);

            // Return DataQueryResponse with all dataframes
            return {
              data: [dataFrame],
              state: LoadingState.Streaming,
            };
          })
        );
      }),
      ...targetDataFrames.map(({ dataFrame }) => {
        return interval(100).pipe(
          map(() => {
            dataFrame.add({
              time: Date.now(),
            });
            return {
              data: [dataFrame],
              state: LoadingState.Streaming,
            };
          })
        );
      })
    );
  }

  private addPolyphonicFields(dataFrame: CircularDataFrame<PolyphonicDataFields>, midiMessage: MIDIMessageEvent) {
    if (!midiMessage.data) {
      dataFrame.add({ time: Date.now() });
      return;
    }
    const [_status, note, velocity] = midiMessage.data;
    const noteName = this.midiNoteToNoteName(note);
    dataFrame.add({ time: Date.now(), [noteName]: velocity === 0 ? null : velocity });
  }

  handleMidiMessage(event: MIDIMessageEvent) {
    console.log(event);

    if (!event.data || event.data.length < 3) {
      return;
    }

    const [status, note, velocity] = event.data;
    const messageType = status & 0xf0; // Get the message type (upper 4 bits)

    // Handle Note On (0x90) and Note Off (0x80) messages
    if (messageType === 0x90 || messageType === 0x80) {
      const isNoteOn = messageType === 0x90;
      this.playMidiNote(note, velocity, isNoteOn);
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
    // Test the piano by playing a chord
    if (this.piano) {
      try {
        if (Tone.context.state !== 'running') {
          await Tone.start();
        }

        // Wait for samples to load and play a test chord
        await Tone.loaded();
        this.piano.triggerAttackRelease(['C4', 'E4', 'G4'], '2n');

        return {
          status: 'success',
          message: 'MIDI datasource connected successfully! Piano test chord played.',
        };
      } catch (error) {
        console.error('Audio test failed:', error);
        return {
          status: 'success',
          message: 'MIDI datasource connected (audio test failed - user interaction may be required)',
        };
      }
    }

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
   * Convert MIDI note number to note name with octave
   */
  private midiNoteToNoteName(midiNote: number): string {
    const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const octave = Math.floor(midiNote / 12) - 1;
    const noteIndex = midiNote % 12;
    return noteNames[noteIndex] + octave;
  }

  /**
   * Play a MIDI note using the piano sampler
   */
  private async playMidiNote(midiNote: number, velocity: number, isNoteOn: boolean) {
    if (!this.piano) {
      console.warn('Piano sampler not initialized');
      return;
    }

    // Initialize audio context on first interaction (required by browsers)
    if (!this.isAudioInitialized) {
      try {
        if (Tone.context.state !== 'running') {
          await Tone.start();
        }
        this.isAudioInitialized = true;
      } catch (error) {
        console.error('Failed to start audio context:', error);
        return;
      }
    }

    const noteName = this.midiNoteToNoteName(midiNote);
    const normalizedVelocity = velocity / 127; // Convert MIDI velocity (0-127) to (0-1)

    if (isNoteOn && velocity > 0) {
      // Note on with velocity
      this.piano.triggerAttack(noteName, undefined, normalizedVelocity);
    } else {
      // Note off or note on with velocity 0
      this.piano.triggerRelease(noteName);
    }
  }
}
