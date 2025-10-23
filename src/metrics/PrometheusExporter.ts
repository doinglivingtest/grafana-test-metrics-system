import { TestMetric, MetricsExporterConfig } from './types';

/**
 * PrometheusExporter - Exports metrics to Prometheus Pushgateway
 */
export class PrometheusExporter {
  private pushgatewayUrl: string;
  private jobName: string;
  private instance: string;

  constructor(
    config: MetricsExporterConfig,
    jobName: string = 'test-metrics',
    instance: string = 'localhost'
  ) {
    this.pushgatewayUrl = config.prometheusUrl || 'http://localhost:9091';
    this.jobName = jobName;
    this.instance = instance;
  }

  /**
   * Push metrics to Prometheus Pushgateway
   */
  async pushMetrics(metrics: TestMetric[]): Promise<void> {
    if (metrics.length === 0) {
      console.log('No metrics to push');
      return;
    }

    try {
      // ✅ optional cleanup before push to avoid conflicts
      await this.deleteMetrics();

      const groupedMetrics = this.groupMetricsByName(metrics);
      const prometheusFormat = this.convertToPrometheusFormat(groupedMetrics);

      await this.sendToPushgateway(prometheusFormat);
      console.log(`✓ Pushed ${metrics.length} metrics to Prometheus`);
    } catch (error) {
      console.error('❌ Failed to push metrics to Prometheus:', error);
      throw error;
    }
  }

  /**
   * Group metrics by name
   */
  private groupMetricsByName(metrics: TestMetric[]): Map<string, TestMetric[]> {
    const grouped = new Map<string, TestMetric[]>();

    for (const metric of metrics) {
      if (!grouped.has(metric.name)) grouped.set(metric.name, []);
      grouped.get(metric.name)!.push(metric);
    }
    return grouped;
  }

  /**
   * Convert metrics to Prometheus text format (without timestamps)
   */
  private convertToPrometheusFormat(
    groupedMetrics: Map<string, TestMetric[]>
  ): string {
    const lines: string[] = [];

    groupedMetrics.forEach((metrics, name) => {
      // Aggregate metrics by their labels to avoid sending the same
      // name+label combination multiple times in the same payload.
      // For counters we sum values; for gauges we take the last value.
      const metric = metrics[0];

      lines.push(`# HELP ${name} ${metric.help || `Test metric: ${name}`}`);
      lines.push(`# TYPE ${name} ${metric.type}`);

      const aggregated = this.aggregateMetrics(metrics);

      aggregated.forEach((m) => {
        const labels = this.formatLabels(m.labels);
        const value = this.formatValue(m.value);
        // Pushgateway doesn’t allow timestamps in text format for pushes
        lines.push(`${name}${labels} ${value}`);
      });

      lines.push('');
    });

    return lines.join('\n');
  }

  /**
   * Aggregate metrics that share the same label set.
   * - Counters: sum
   * - Gauges: last value
   */
  private aggregateMetrics(metrics: TestMetric[]): TestMetric[] {
    const map = new Map<string, TestMetric>();

    for (const m of metrics) {
      const labels = m.labels || {};
      // create deterministic key for label set
      const key = Object.keys(labels)
        .sort()
        .map(k => `${k}:${String(labels[k])}`)
        .join('|');

      const existing = map.get(key);
      if (!existing) {
        // clone to avoid mutating original
        map.set(key, { ...m, labels: { ...labels } });
        continue;
      }

      // Aggregate based on type
      if (m.type === 'counter') {
        existing.value = (existing.value || 0) + (m.value || 0);
      } else {
        // For gauges and others, keep the latest value
        existing.value = m.value;
      }
      // preserve help/type from the first encountered
      map.set(key, existing);
    }

    return Array.from(map.values());
  }

  /**
   * Format labels safely
   */
  private formatLabels(labels: Record<string, string | number>): string {
    // Remove grouping labels that Pushgateway sets via the URL to avoid
    // sending them inside each metric (which causes "collected metric ... was collected before with the same name and label values").
    const filtered = Object.entries(labels).filter(([k]) => k !== 'job' && k !== 'instance');

    const labelPairs = filtered
      .filter(([_, value]) => value !== undefined && value !== null && value !== '')
      .map(([key, value]) => {
        const sanitizedKey = key.replace(/[^a-zA-Z0-9_]/g, '_');
        const escapedValue = String(value)
          .replace(/\\/g, '\\\\')
          .replace(/"/g, '\\"')
          .replace(/\n/g, '\\n');
        return `${sanitizedKey}="${escapedValue}"`;
      });

    return labelPairs.length > 0 ? `{${labelPairs.join(',')}}` : '';
  }

  /**
   * Format values for Prometheus
   */
  private formatValue(value: number): string {
    if (isNaN(value)) return 'NaN';
    if (!isFinite(value)) return value > 0 ? '+Inf' : '-Inf';
    return value.toString();
  }

  /**
   * Send metrics to Pushgateway (using PUT)
   */
  private async sendToPushgateway(data: string): Promise<void> {
    const url = `${this.pushgatewayUrl}/metrics/job/${this.jobName}/instance/${this.instance}`;

    try {
      const response = await fetch(url, {
        method: 'PUT', // ✅ replaces old metrics safely
        headers: { 'Content-Type': 'text/plain; version=0.0.4' },
        body: data,
      });

      if (!response.ok) {
        throw new Error(`Pushgateway responded with status ${response.status}`);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('fetch')) {
        return this.sendWithNodeHttp(url, data);
      }
      throw error;
    }
  }

  /**
   * Fallback using Node.js http module
   */
  private async sendWithNodeHttp(url: string, data: string): Promise<void> {
    const http = require('http');
    const https = require('https');
    const urlModule = require('url');

    const parsedUrl = urlModule.parse(url);
    const client = parsedUrl.protocol === 'https:' ? https : http;

    return new Promise((resolve, reject) => {
      const options = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port,
        path: parsedUrl.path,
        method: 'PUT',
        headers: {
          'Content-Type': 'text/plain; version=0.0.4',
          'Content-Length': Buffer.byteLength(data),
        },
      };

      const req = client.request(options, (res: any) => {
        if (res.statusCode && res.statusCode >= 400) {
          reject(new Error(`HTTP ${res.statusCode}`));
        } else {
          resolve();
        }
      });

      req.on('error', reject);
      req.write(data);
      req.end();
    });
  }

  /**
   * Delete metrics before push
   */
  async deleteMetrics(): Promise<void> {
    const url = `${this.pushgatewayUrl}/metrics/job/${this.jobName}/instance/${this.instance}`;
    try {
      const response = await fetch(url, { method: 'DELETE' });
      if (response.ok) console.log('🧹 Cleared old metrics');
    } catch {
      // Safe to ignore if delete fails
    }
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.pushgatewayUrl}/-/healthy`);
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Utility to create a metric
   */
  createMetric(
    name: string,
    value: number,
    labels: Record<string, string | number> = {},
    help?: string
  ): TestMetric {
    return {
      name,
      value,
      type: 'gauge',
      labels,
      help,
    };
  }
}
