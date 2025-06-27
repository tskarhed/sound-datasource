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

import { MyQuery, MyDataSourceOptions, DEFAULT_QUERY } from './types';
import { merge, Observable, Subject, map, startWith } from 'rxjs';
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
  private drumkit: Tone.Sampler | null = null;
  private isAudioInitialized = false;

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
    // Create a separate CircularDataFrame for each target
    const targetDataFrames = options.targets.map((target, index) => {
      const midiMessageStream = new Subject<MIDIMessageEvent>();
      const circularDataFrame = new CircularDataFrame({
        capacity: 1000,
      });

      // Get the corresponding MIDI input object from the id
      let midiInputObject: MIDIInput | undefined;
      if (target.midiInput) {
        navigator
          .requestMIDIAccess()
          .then((access) => {
            const inputs = Array.from(access.inputs.values());
            midiInputObject = inputs.find((input) => input.name === target.midiInput);
            if (!midiInputObject) {
              // Return error so query fails

              throw new Error(`MIDI input with name ${target.midiInput} not found`);
            }

            midiInputObject.onmidimessage = (event) => {
              console.log('MIDI message received', event);
              this.handleMidiMessage(event, target); // Pass the target to access drumMode
              midiMessageStream.next(event);
            };
          })
          .catch((error) => {
            console.error('Error initializing MIDI input', error);
            return {
              data: [],
              state: LoadingState.Error,
              error: error,
            };
          });
      }

      // Set the name for the dataframe
      circularDataFrame.name = midiInputObject?.name || `Target ${index + 1}`;

      // Add fields to the dataframe
      circularDataFrame.addField({ name: 'time', type: FieldType.time, config: {} });

      for (
        let i = target.fieldRange?.[1] || MIDI_FIELDS_END_INDEX;
        i >= (target.fieldRange?.[0] || MIDI_FIELDS_START_INDEX);
        i--
      ) {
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
      })
    ).pipe(
      startWith({
        data: [targetDataFrames[0].dataFrame],
        state: LoadingState.Streaming,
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

  handleMidiMessage(event: MIDIMessageEvent, target?: MyQuery) {
    console.log(event);

    if (!event.data || event.data.length < 3) {
      return;
    }

    const [status, note, velocity] = event.data;
    const messageType = status & 0xf0;
    const drumMode = target?.drumMode || false;

    // AGGRESSIVE DEBUGGING - let's see exactly what the OP-1 is sending
    console.warn(`RAW MIDI DATA: status=${status}, note=${note}, velocity=${velocity}`);
    console.warn(`MESSAGE TYPE: ${messageType.toString(16)} (0x90=noteOn, 0x80=noteOff)`);

    // Force logging to always appear
    (window as any).midiDebug = (window as any).midiDebug || [];
    (window as any).midiDebug.push(`Raw: status=${status}, note=${note}, vel=${velocity}, drumMode=${drumMode}`);

    // Also log to console aggressively
    console.warn(`MIDI: Note=${note}, Velocity=${velocity}, DrumMode=${drumMode}`);

    if (messageType === 0x90 || messageType === 0x80) {
      const isNoteOn = messageType === 0x90;

      if (drumMode) {
        console.warn(`DRUM MODE: isNoteOn=${isNoteOn}, velocity=${velocity}`);
        // Drum mode: only trigger on note-on with velocity
        if (isNoteOn && velocity > 0) {
          const originalNoteName = this.midiNoteToNoteName(note);
          const drumNote = this.mapPianoToDrum(note);
          const drumNoteName = this.midiNoteToNoteName(drumNote);
          console.warn(`DRUM: Original ${note} (${originalNoteName}) -> Mapped ${drumNote} (${drumNoteName})`);
          this.playDrumSound(drumNote, velocity);
        }
      } else {
        console.warn(`PIANO MODE: Playing note ${note}`);
        // Piano mode: handle both note-on and note-off, avoid drums entirely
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
   * Initialize the drumkit using high-quality samples from drumhaus (set 5)
   * Fixed C2 octave mapping: C2-B2 (MIDI 48-59)
   */
  private initializeDrumkit() {
    this.drumkit = new Tone.Sampler({
      urls: {
        // C2 octave mapping (MIDI 48-59) - fixed octave, no shifting
        C2: 'hs_kick.wav', // MIDI note 48 - Kick Drum
        'C#2': 'hs_kick2.wav', // MIDI note 49 - Kick variation
        D2: 'hs_snare.wav', // MIDI note 50 - Snare Drum
        'D#2': 'hs_clap.wav', // MIDI note 51 - Hand Clap
        E2: 'hs_hat.wav', // MIDI note 52 - Closed Hi-Hat
        F2: 'hs_ohat.wav', // MIDI note 53 - Open Hi-Hat
        'F#2': 'hs_crash.wav', // MIDI note 54 - Crash Cymbal
        G2: 'hs_perc.wav', // MIDI note 55 - Percussion/Tambourine
        // Fill remaining keys with variations
        'G#2': 'hs_kick.wav', // MIDI note 56 - Kick (repeat)
        A2: 'hs_snare.wav', // MIDI note 57 - Snare (repeat)
        'A#2': 'hs_hat.wav', // MIDI note 58 - Hat (repeat)
        B2: 'hs_crash.wav', // MIDI note 59 - Crash (repeat)
      },
      attack: 0,
      release: 0.3,
      baseUrl: 'https://raw.githubusercontent.com/mxfng/drumhaus/main/public/samples/5/',
    }).toDestination();
  }

  /**
   * Convert MIDI note number to note name with octave
   * MIDI note 60 = C4 (middle C), so MIDI note 48 = C2
   */
  private midiNoteToNoteName(midiNote: number): string {
    const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const octave = Math.floor(midiNote / 12) - 2; // Fixed: -2 instead of -1
    const noteIndex = midiNote % 12;
    return noteNames[noteIndex] + octave;
  }

  /**
   * Map any piano key to the C2 octave drum sounds (MIDI 48-59)
   * Fixed mapping: all notes map to C2 octave based on note within octave
   */
  private mapPianoToDrum(pianoNote: number): number {
    // Get the note within an octave (0-11)
    const noteInOctave = pianoNote % 12;

    // Map to C2 octave (MIDI 48-59) - FIXED OCTAVE
    // C2=48, C#2=49, D2=50, D#2=51, E2=52, F2=53, F#2=54, G2=55, G#2=56, A2=57, A#2=58, B2=59
    return 48 + noteInOctave;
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
    console.warn(`playDrumSound called: midiNote=${midiNote}, velocity=${velocity}`);
    console.warn(`drumkit exists:`, !!this.drumkit);

    if (!this.drumkit || velocity === 0) {
      console.warn(`Exiting: drumkit=${!!this.drumkit}, velocity=${velocity}`);
      return;
    }

    if (!this.isAudioInitialized) {
      console.warn(`Initializing audio...`);
      try {
        if (Tone.context.state !== 'running') {
          await Tone.start();
        }
        this.isAudioInitialized = true;
        console.warn(`Audio initialized successfully`);
      } catch (error) {
        console.warn(`Audio init failed:`, error);
        return;
      }
    }

    const noteName = this.midiNoteToNoteName(midiNote);
    const normalizedVelocity = velocity / 127;

    console.warn(`Trying to play: ${noteName} with velocity ${normalizedVelocity}`);

    try {
      await Tone.loaded(); // Make sure samples are loaded
      this.drumkit.triggerAttackRelease(noteName, '8n', undefined, normalizedVelocity);
      console.warn(`SUCCESS: Played ${noteName}`);
    } catch (error) {
      console.warn(`FAILED to play ${noteName}:`, error);
      // Fallback to kick drum
      try {
        this.drumkit.triggerAttackRelease('C1', '8n', undefined, normalizedVelocity);
        console.warn(`FALLBACK: Played C1 kick`);
      } catch (fallbackError) {
        console.warn(`FALLBACK FAILED:`, fallbackError);
      }
    }
  }
}
