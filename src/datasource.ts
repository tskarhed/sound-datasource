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
import { merge, Observable, Subject, map, filter } from 'rxjs';

export class DataSource extends DataSourceApi<MyQuery, MyDataSourceOptions> {
  baseUrl: string;

  constructor(instanceSettings: DataSourceInstanceSettings<MyDataSourceOptions>) {
    super(instanceSettings);
    this.baseUrl = instanceSettings.url!;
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
      circularDataFrame.addField({ name: 'Time', type: FieldType.time, config: {} });
      circularDataFrame.addField({ name: 'Value', type: FieldType.number });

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
            if (!event.data || event.data[2] === 0) {
              return null;
            }

            // Add data to the dataframe
            dataFrame.add({
              Time: Date.now(),
              Value: event.data[1],
            });

            // Return DataQueryResponse with all dataframes
            return {
              data: targetDataFrames.map(({ dataFrame: df }) => df),
              state: LoadingState.Streaming,
            };
          }),
          filter((response) => response !== null)
        );
      })
    );
  }

  handleMidiMessage(event: MIDIMessageEvent) {
    console.log(event);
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
      message: 'Success',
    };
  }
}
