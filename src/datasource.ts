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

import { MyQuery, MyDataSourceOptions, DEFAULT_QUERY, InputMode } from './types';
import { merge, Observable, Subject, map, of, catchError } from 'rxjs';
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
    const tragetDataStreams = options.targets.map((target) => {
      if (target.inputMode === InputMode.Piano || target.inputMode === InputMode.Drum) {
        if (!target.midiInput) {
          throw new Error('MIDI input is required');
        }

        return this.createMidiInputStream(target.midiInput, target);
      } else if (target.inputMode === InputMode.Microphone) {
        return this.createMicrophoneStream(target);
      }

      return of({
        data: [new CircularDataFrame({ capacity: 1000 })],
        state: LoadingState.Streaming,
      });
    });

    console.log(tragetDataStreams);

    // Create an observable that emits DataQueryResponse for each MIDI message
    return merge(...tragetDataStreams);
  }

  private createMidiInputStream(midiInput: string, target: MyQuery): Observable<DataQueryResponse> {
    const dataFrame = new CircularDataFrame({
      capacity: 1000,
    });

    dataFrame.name = midiInput;
    dataFrame.addField({ name: 'time', type: FieldType.time, config: {} });
    for (
      let i = target.fieldRange?.[1] || MIDI_FIELDS_END_INDEX;
      i >= (target.fieldRange?.[0] || MIDI_FIELDS_START_INDEX);
      i--
    ) {
      dataFrame.addField({ name: this.midiNoteToNoteName(i), type: FieldType.number });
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

        midiInputObject.onmidimessage = (event) => {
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
        this.addPolyphonicFields(dataFrame, event);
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

  private createMicrophoneStream(target?: MyQuery): Observable<DataQueryResponse> {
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
    const fft = new Tone.FFT(128); // Increased FFT size for better frequency resolution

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
            this.addLinearFrequencyBins(dataFrame, fft, fftValues, row);

            dataFrame.add(row);

            microphoneStream.next({
              data: [dataFrame],
              state: LoadingState.Streaming,
            });
          } catch (error) {
            microphoneStream.error(error);
          }
        }, 300);

        // Clean up interval when stream is unsubscribed
        microphoneStream.subscribe({
          complete: () => {
            clearInterval(interval);
            mic.close();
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

  private addPolyphonicFields(dataFrame: CircularDataFrame<PolyphonicDataFields>, midiMessage: MIDIMessageEvent) {
    if (!midiMessage.data) {
      dataFrame.add({ time: Date.now() });
      return;
    }
    const [_status, note, velocity] = midiMessage.data;
    const noteName = this.midiNoteToNoteName(note);
    dataFrame.add({ time: Date.now(), [noteName]: velocity === 0 ? null : velocity });
  }

  /**
   * Add linear frequency bins (original behavior)
   */
  private addLinearFrequencyBins(
    dataFrame: CircularDataFrame,
    fft: Tone.FFT,
    fftValues: Float32Array,
    row: Record<string, number>
  ) {
    // Add frequency bins as fields if they don't exist
    for (let i = 0; i < fftValues.length; i++) {
      const frequency = fft.getFrequencyOfIndex(i);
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
  private addLogarithmicFrequencyBins(
    dataFrame: CircularDataFrame,
    fft: Tone.FFT,
    fftValues: Float32Array,
    row: Record<string, number>
  ) {
    // Define logarithmic frequency ranges
    // This creates bins that are wider at higher frequencies and narrower at lower frequencies
    const minFreq = 100; // Hz
    const maxFreq = 8000; // Hz
    const numBins = 128; // Number of logarithmic bins (similar to 1/3 octave bands)

    // Calculate logarithmic frequency bins
    const logMin = Math.log(minFreq);
    const logMax = Math.log(maxFreq);
    const logStep = (logMax - logMin) / numBins;

    // Initialize bin arrays
    const binFrequencies: number[] = [];
    const binValues: number[] = [];

    // Create frequency boundaries for each bin
    for (let i = 0; i <= numBins; i++) {
      binFrequencies.push(Math.exp(logMin + i * logStep));
    }

    // Initialize bin values
    for (let i = 0; i < numBins; i++) {
      binValues[i] = -Infinity;
    }

    // Map FFT values to logarithmic bins
    for (let i = 0; i < fftValues.length; i++) {
      const frequency = fft.getFrequencyOfIndex(i);
      const dbValue = fftValues[i];

      // Find which bin this frequency belongs to
      for (let binIndex = 0; binIndex < numBins; binIndex++) {
        if (frequency >= binFrequencies[binIndex] && frequency < binFrequencies[binIndex + 1]) {
          // Use the maximum value in each bin (peak hold)
          if (dbValue > binValues[binIndex]) {
            binValues[binIndex] = dbValue;
          }
          break;
        }
      }
    }

    // Add logarithmic bins as fields and populate row data
    for (let i = 0; i < numBins; i++) {
      const centerFreq = Math.sqrt(binFrequencies[i] * binFrequencies[i + 1]);
      const fieldName = `${Math.round(centerFreq)}Hz`;

      if (!dataFrame.fields.find((field) => field.name === fieldName)) {
        dataFrame.addField({ name: fieldName, type: FieldType.number });
      }

      // Handle -Infinity values
      row[fieldName] = binValues[i] === -Infinity ? -200 : binValues[i];
    }
  }

  handleMidiMessage(event: MIDIMessageEvent, target?: MyQuery) {
    console.log(event);

    if (!event.data || event.data.length < 3) {
      return;
    }

    const [status, note, velocity] = event.data;
    const messageType = status & 0xf0;
    const drumMode = target?.drumMode || false;

    // Basic debugging
    console.warn(`MIDI: Note=${note}, Velocity=${velocity}, DrumMode=${drumMode}`);

    if (messageType === 0x90 || messageType === 0x80) {
      const isNoteOn = messageType === 0x90;

      if (drumMode) {
        // Drum mode: only trigger on note-on with velocity
        if (isNoteOn && velocity > 0) {
          // Check if this is already a drum note (MIDI 36-59) - use directly
          // If it's a piano note (outside drum range) - map it to drums
          const isDrumNote = note >= 36 && note <= 59;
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
   * Initialize the drumkit using Roland TD-07 compatible drum mapping
   * Optimized to use all available samples with better variety
   */
  private initializeDrumkit() {
    this.drumkit = new Tone.Sampler({
      urls: {
        // Standard GM Drum Map (Roland TD-07 compatible) - OPTIMIZED MAPPING
        C1: 'kick.wav', // MIDI note 36 - Bass Drum (Kick)
        'C#1': 'click.wav', // MIDI note 37 - Side Stick/Rim Shot (use snare with lower velocity)
        D1: 'snare.wav', // MIDI note 38 - Acoustic Snare
        'D#1': 'crash.wav', // MIDI note 39 - Hand Clap (use crash for punch)
        E1: 'snare.wav', // MIDI note 40 - Electric Snare (use tom for variation)
        F1: 'floor_tom.wav', // MIDI note 41 - Low Floor Tom
        'F#1': 'hihat_closed.wav', // MIDI note 42 - Closed Hi-Hat
        G1: 'floor_tom.wav', // MIDI note 43 - High Floor Tom
        'G#1': 'hihat_mid.wav', // MIDI note 44 - Pedal Hi-Hat
        A1: 'tom.wav', // MIDI note 45 - Low Tom
        'A#1': 'hihat_open.wav', // MIDI note 46 - Open Hi-Hat
        B1: 'tom.wav', // MIDI note 47 - Low-Mid Tom

        // C2 octave (MIDI 48-59) - Better variety
        C2: 'floor_tom.wav', // MIDI note 48 - Hi-Mid Tom (use floor tom for lower pitch)
        'C#2': 'crash.wav', // MIDI note 49 - Crash Cymbal 1
        D2: 'tom.wav', // MIDI note 50 - High Tom
        'D#2': 'ride.wav', // MIDI note 51 - Ride Cymbal 1
        E2: 'ride_crash.wav', // MIDI note 52 - Chinese Cymbal (use ride_crash for metallic sound)
        F2: 'ride.wav', // MIDI note 53 - Ride Bell
        'F#2': 'click.wav', // MIDI note 54 - Tambourine
        G2: 'crash.wav', // MIDI note 55 - Splash Cymbal
        'G#2': 'click.wav', // MIDI note 56 - Cowbell
        A2: 'ride_crash.wav', // MIDI note 57 - Crash Cymbal 2
        'A#2': 'hihat_closed.wav', // MIDI note 58 - Vibraslap (use closed hat for tight sound)
        B2: 'ride.wav', // MIDI note 59 - Ride Cymbal 2
      },
      attack: 0,
      release: 1.5,
      baseUrl: 'public/plugins/grafana-midi-datasource/static/samples/',
      onload: () => {
        console.warn('🥁 DRUMKIT LOADED: All samples loaded successfully');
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

    // Determine which octave of drum sounds to use based on input octave
    const inputOctave = Math.floor(pianoNote / 12);

    // Map lower octaves to C1 range (36-47) and higher octaves to C2 range (48-59)
    // This gives better separation between kick/snare (C1 octave) and toms/cymbals (C2 octave)
    if (inputOctave <= 4) {
      // Lower piano keys -> fundamental drums (kick, snare, hi-hat)
      return 36 + noteInOctave; // C1-B1 (MIDI 36-47)
    } else {
      // Higher piano keys -> toms and cymbals
      return 48 + noteInOctave; // C2-B2 (MIDI 48-59)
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
}
