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
import { Observable } from 'rxjs';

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
      const circularDataFrame = new CircularDataFrame({
        capacity: 1000,
      });

      // Set the name for the dataframe
      circularDataFrame.name = target.midiInput?.name || `Target ${index + 1}`;

      // Subscribe to MIDI updates
      if (target.midiInput) {
        const midiInput = target.midiInput;
        midiInput.onmidimessage = (event) => {
          this.handleMidiMessage(event);
        };
      }

      // Add fields to the dataframe
      circularDataFrame.addField({ name: 'Time', type: FieldType.time, config: {} });
      circularDataFrame.addField({ name: 'Value', type: FieldType.number });

      return circularDataFrame;
    });

    return new Observable<DataQueryResponse>((subscriber) => {
      // Example: Simulate a live stream that emits data every second
      let counter = 0;
      const intervalId = setInterval(() => {
        counter++;

        // Add data to each dataframe
        targetDataFrames.forEach((dataFrame, index) => {
          dataFrame.add({
            Time: Date.now(),
            Value: Math.random() * 100 + index * 10, // Different values for each target
          });
        });

        subscriber.next({ data: targetDataFrames, state: LoadingState.Streaming });

        // Optional: Stop the stream after a certain number of updates
        // if (counter > 20) {
        //   subscriber.complete();
        // }
      }, 50);

      // Important: Provide an unsubscribe function to clean up resources
      return () => {
        clearInterval(intervalId);
        console.log('Streaming subscription unsubscribed.');
      };
    });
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
