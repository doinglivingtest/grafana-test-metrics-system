import { TestMetric, InfluxDBPoint, MetricsExporterConfig } from './types';

/**
 * InfluxDBExporter - Exports metrics to InfluxDB for time-series storage
 */
export class InfluxDBExporter {
  private influxUrl: string;
  private token: string;
  private org: string;
  private bucket: string;
  private batchSize: number;
  private retryAttempts: number;

  constructor(config: MetricsExporterConfig) {
    this.influxUrl = config.influxdbUrl || 'http://localhost:8086';
    this.token = config.influxdbToken || '';
    this.org = config.influxdbOrg || 'test-metrics';
    this.bucket = config.influxdbBucket || 'test_metrics';
    this.batchSize = config.batchSize || 100;
    this.retryAttempts = config.retryAttempts || 3;
  }

  /**
   * Write metrics to InfluxDB
   */
  async writeMetrics(metrics: TestMetric[]): Promise<void> {
    if (metrics.length === 0) {
      console.log('No metrics to write to InfluxDB');
      return;
    }

    try {
      const points = this.convertToInfluxPoints(metrics);
      await this.writeBatch(points);
      console.log(`✓ Wrote ${metrics.length} metrics to InfluxDB`);
    } catch (error) {
      console.error('Failed to write metrics to InfluxDB:', error);
      // Don't throw - allow test execution to continue
      if (error instanceof Error) {
        if (error.message.includes('unauthorized')) {
          console.error('Hint: Check InfluxDB token in configuration');
        } else if (error.message.includes('not found')) {
          console.error('Hint: Check bucket name exists in InfluxDB');
        }
      }
    }
  }

  /**
   * Convert test metrics to InfluxDB points
   */
  private convertToInfluxPoints(metrics: TestMetric[]): InfluxDBPoint[] {
    return metrics.map(metric => {
      // Separate tags (strings) from fields (numbers/booleans)
      const tags: Record<string, string> = {};
      const fields: Record<string, number | string | boolean> = {
        value: metric.value
      };

      // Process labels - strings go to tags, numbers to fields
      Object.entries(metric.labels).forEach(([key, value]) => {
        if (typeof value === 'string') {
          tags[key] = value;
        } else {
          fields[`${key}_value`] = value;
        }
      });

      // Add metric type as tag
      tags.metric_type = metric.type;

      return {
        measurement: metric.name,
        tags,
        fields,
        timestamp: metric.timestamp! * 1000000 // Convert to nanoseconds
      };
    });
  }

  /**
   * Write points in batches
   */
  private async writeBatch(points: InfluxDBPoint[]): Promise<void> {
    const batches = this.createBatches(points, this.batchSize);

    for (const batch of batches) {
      await this.writePointsBatch(batch);
    }
  }

  /**
   * Create batches from points array
   */
  private createBatches<T>(array: T[], size: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      batches.push(array.slice(i, i + size));
    }
    return batches;
  }

  /**
   * Write a single batch of points
   */
  private async writePointsBatch(points: InfluxDBPoint[]): Promise<void> {
    const lineProtocol = this.convertToLineProtocol(points);
    const url = `${this.influxUrl}/api/v2/write?org=${this.org}&bucket=${this.bucket}&precision=ns`;

    let lastError: Error | null = null;

    for (let attempt = 0; attempt < this.retryAttempts; attempt++) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Authorization': `Token ${this.token}`,
            'Content-Type': 'text/plain; charset=utf-8',
          },
          body: lineProtocol,
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`InfluxDB error ${response.status}: ${errorText}`);
        }

        return; // Success
      } catch (error) {
        lastError = error as Error;
        if (attempt < this.retryAttempts - 1) {
          await this.delay(Math.pow(2, attempt) * 1000); // Exponential backoff
        }
      }
    }

    throw new Error(`Failed after ${this.retryAttempts} attempts: ${lastError?.message}`);
  }

  /**
   * Convert points to InfluxDB line protocol
   */
  private convertToLineProtocol(points: InfluxDBPoint[]): string {
    return points.map(point => {
      const measurement = this.escapeInfluxKey(point.measurement);
      const tagSet = this.formatTags(point.tags);
      const fieldSet = this.formatFields(point.fields);
      const timestamp = point.timestamp;

      return `${measurement}${tagSet} ${fieldSet} ${timestamp}`;
    }).join('\n');
  }

  /**
   * Format tags for line protocol
   */
  private formatTags(tags: Record<string, string>): string {
    const tagPairs = Object.entries(tags)
      .filter(([_, value]) => value !== undefined && value !== '')
      .map(([key, value]) => {
        const escapedKey = this.escapeInfluxKey(key);
        const escapedValue = this.escapeInfluxTagValue(value);
        return `${escapedKey}=${escapedValue}`;
      });

    return tagPairs.length > 0 ? `,${tagPairs.join(',')}` : '';
  }

  /**
   * Format fields for line protocol
   */
  private formatFields(fields: Record<string, number | string | boolean>): string {
    const fieldPairs = Object.entries(fields)
      .filter(([_, value]) => value !== undefined)
      .map(([key, value]) => {
        const escapedKey = this.escapeInfluxKey(key);
        const formattedValue = this.formatFieldValue(value);
        return `${escapedKey}=${formattedValue}`;
      });

    return fieldPairs.join(',');
  }

  /**
   * Format field value based on type
   */
  private formatFieldValue(value: number | string | boolean): string {
    if (typeof value === 'string') {
      return `"${this.escapeInfluxString(value)}"`;
    } else if (typeof value === 'boolean') {
      return value ? 'true' : 'false';
    } else if (Number.isInteger(value)) {
      return `${value}i`;
    } else {
      return value.toString();
    }
  }

  /**
   * Escape special characters in InfluxDB keys
   */
  private escapeInfluxKey(key: string): string {
    return key.replace(/[,= ]/g, '\\$&');
  }

  /**
   * Escape tag values
   */
  private escapeInfluxTagValue(value: string): string {
    return value.replace(/[,= ]/g, '\\$&');
  }

  /**
   * Escape string field values
   */
  private escapeInfluxString(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  /**
   * Query metrics from InfluxDB
   */
  async queryMetrics(query: string): Promise<any> {
    const url = `${this.influxUrl}/api/v2/query?org=${this.org}`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Token ${this.token}`,
          'Content-Type': 'application/vnd.flux',
        },
        body: query,
      });

      if (!response.ok) {
        throw new Error(`Query failed: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Failed to query InfluxDB:', error);
      throw error;
    }
  }

  /**
   * Get metrics for a time range
   */
  async getMetricsInRange(
    measurement: string,
    startTime: string,
    stopTime: string = 'now()'
  ): Promise<any> {
    const query = `
      from(bucket: "${this.bucket}")
        |> range(start: ${startTime}, stop: ${stopTime})
        |> filter(fn: (r) => r._measurement == "${measurement}")
    `;

    return await this.queryMetrics(query);
  }

  /**
   * Health check for InfluxDB
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.influxUrl}/health`);
      const health = await response.json() as any;
      return health.status === 'pass';
    } catch {
      return false;
    }
  }

  /**
   * Delay utility for retries
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Delete data from a bucket
   */
  async deleteData(
    start: string,
    stop: string,
    predicate: string = ''
  ): Promise<void> {
    const url = `${this.influxUrl}/api/v2/delete?org=${this.org}&bucket=${this.bucket}`;
    
    const body = {
      start,
      stop,
      ...(predicate && { predicate })
    };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Token ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        throw new Error(`Delete failed: ${response.status}`);
      }

      console.log('✓ Data deleted from InfluxDB');
    } catch (error) {
      console.error('Failed to delete data:', error);
      throw error;
    }
  }
}
