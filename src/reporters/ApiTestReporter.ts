import { MetricsCollector } from '../metrics/MetricsCollector';
import { PrometheusExporter } from '../metrics/PrometheusExporter';
import { InfluxDBExporter } from '../metrics/InfluxDBExporter';
import { ApiTestResult } from '../metrics/types';

/**
 * ApiTestReporter - Collects and reports API test metrics
 */
export class ApiTestReporter {
  private collector: MetricsCollector;
  private prometheusExporter: PrometheusExporter;
  private influxExporter: InfluxDBExporter;
  private apiCalls: Map<string, ApiTestResult[]> = new Map();

  constructor() {
    this.collector = new MetricsCollector('api-tests');

    const config = {
      prometheusUrl: process.env.PROMETHEUS_PUSHGATEWAY_URL || 'http://localhost:9091',
      influxdbUrl: process.env.INFLUXDB_URL || 'http://localhost:8086',
      influxdbToken: process.env.INFLUXDB_TOKEN || '',
      influxdbOrg: process.env.INFLUXDB_ORG || 'test-metrics',
      influxdbBucket: process.env.INFLUXDB_BUCKET || 'test_metrics',
    };

    this.prometheusExporter = new PrometheusExporter(config, 'api-tests');
    this.influxExporter = new InfluxDBExporter(config);
  }

  /**
   * Record an API test call
   */
  recordApiCall(result: ApiTestResult): void {
    const endpoint = result.endpoint;

    if (!this.apiCalls.has(endpoint)) {
      this.apiCalls.set(endpoint, []);
    }
    this.apiCalls.get(endpoint)!.push(result);

    // Record metrics
    this.collector.recordApiMetrics(
      endpoint,
      result.responseTime,
      result.statusCode,
      result.success,
      result.payloadSize
    );

    // Record status code distribution
    this.collector.recordMetric('api_status_code_total', 1, 'counter', {
      endpoint,
      status_code: result.statusCode.toString(),
      method: result.method
    });

    // Record request size if available
    if (result.requestSize) {
      this.collector.recordMetric('api_request_size_bytes', result.requestSize, 'gauge', {
        endpoint,
        method: result.method
      });
    }

    // Record response time percentiles
    this.recordResponseTimePercentiles(endpoint, result.responseTime);

    // Record errors
    if (result.error) {
      this.collector.recordMetric('api_request_errors', 1, 'counter', {
        endpoint,
        error_type: this.categorizeError(result.error)
      });
    }
  }

  /**
   * Record response time percentiles
   */
  private recordResponseTimePercentiles(endpoint: string, responseTime: number): void {
    // Record for different quantiles
    ['0.50', '0.95', '0.99'].forEach(quantile => {
      this.collector.recordMetric('api_response_time_seconds', responseTime / 1000, 'histogram', {
        endpoint,
        quantile
      });
    });
  }

  /**
   * Categorize error type
   */
  private categorizeError(error: string): string {
    if (error.includes('timeout')) return 'timeout';
    if (error.includes('network')) return 'network';
    if (error.includes('401') || error.includes('403')) return 'auth';
    if (error.includes('500') || error.includes('502') || error.includes('503')) return 'server';
    if (error.includes('400') || error.includes('404')) return 'client';
    return 'unknown';
  }

  /**
   * Calculate endpoint statistics
   */
  calculateEndpointStats(): Map<string, any> {
    const stats = new Map<string, any>();

    this.apiCalls.forEach((calls, endpoint) => {
      const responseTimes = calls.map(c => c.responseTime);
      const successCount = calls.filter(c => c.success).length;
      const totalCount = calls.length;

      stats.set(endpoint, {
        total_calls: totalCount,
        success_rate: (successCount / totalCount) * 100,
        avg_response_time: this.average(responseTimes),
        min_response_time: Math.min(...responseTimes),
        max_response_time: Math.max(...responseTimes),
        p50: this.percentile(responseTimes, 0.5),
        p95: this.percentile(responseTimes, 0.95),
        p99: this.percentile(responseTimes, 0.99),
        status_codes: this.getStatusCodeDistribution(calls),
      });
    });

    return stats;
  }

  /**
   * Get status code distribution for endpoint
   */
  private getStatusCodeDistribution(calls: ApiTestResult[]): Record<string, number> {
    const distribution: Record<string, number> = {};

    calls.forEach(call => {
      const code = call.statusCode.toString();
      distribution[code] = (distribution[code] || 0) + 1;
    });

    return distribution;
  }

  /**
   * Calculate average
   */
  private average(values: number[]): number {
    if (values.length === 0) return 0;
    return values.reduce((sum, val) => sum + val, 0) / values.length;
  }

  /**
   * Calculate percentile
   */
  private percentile(values: number[], p: number): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.ceil(sorted.length * p) - 1;
    return sorted[Math.max(0, index)];
  }

  /**
   * Record API availability
   */
  recordApiAvailability(endpoint: string, available: boolean): void {
    this.collector.recordMetric('api_endpoint_availability', available ? 1 : 0, 'gauge', {
      endpoint
    });
  }

  /**
   * Record rate limiting
   */
  recordRateLimit(endpoint: string, limited: boolean, retryAfter?: number): void {
    if (limited) {
      this.collector.recordMetric('api_rate_limit_hits', 1, 'counter', {
        endpoint
      });

      if (retryAfter) {
        this.collector.recordMetric('api_rate_limit_retry_after_seconds', retryAfter, 'gauge', {
          endpoint
        });
      }
    }
  }

  /**
   * Export all metrics
   */
  async exportMetrics(): Promise<void> {
    try {
      console.log('\n📊 Exporting API test metrics...\n');

      // Calculate endpoint statistics
      const endpointStats = this.calculateEndpointStats();

      // Record aggregated metrics
      endpointStats.forEach((stats, endpoint) => {
        this.collector.recordMetric('api_endpoint_success_rate', stats.success_rate, 'gauge', {
          endpoint
        });

        this.collector.recordMetric('api_endpoint_avg_response_time', stats.avg_response_time, 'gauge', {
          endpoint
        });

        this.collector.recordMetric('api_endpoint_total_calls', stats.total_calls, 'gauge', {
          endpoint
        });
      });

      // Get all metrics
      const allMetrics = this.collector.getAllMetrics();

      // Export to Prometheus
      await this.prometheusExporter.pushMetrics(allMetrics);

      // Export to InfluxDB
      await this.influxExporter.writeMetrics(allMetrics);

      // Display summary
      console.log('📈 API Test Metrics Summary:');
      console.log(`   Total Endpoints Tested: ${endpointStats.size}`);
      console.log(`   Total API Calls: ${Array.from(this.apiCalls.values()).flat().length}`);
      
      endpointStats.forEach((stats, endpoint) => {
        console.log(`\n   ${endpoint}:`);
        console.log(`     Success Rate: ${stats.success_rate.toFixed(2)}%`);
        console.log(`     Avg Response: ${stats.avg_response_time.toFixed(2)}ms`);
        console.log(`     P95: ${stats.p95.toFixed(2)}ms`);
        console.log(`     Total Calls: ${stats.total_calls}`);
      });

      console.log('\n✅ API metrics successfully exported\n');
    } catch (error) {
      console.error('❌ Failed to export API metrics:', error);
      throw error;
    }
  }

  /**
   * Clear all recorded metrics
   */
  clear(): void {
    this.collector.clear();
    this.apiCalls.clear();
  }

  /**
   * Get metrics summary as JSON
   */
  getSummary(): string {
    const stats = this.calculateEndpointStats();
    const summary = {
      timestamp: Date.now(),
      endpoints: Array.from(stats.entries()).map(([endpoint, data]) => ({
        endpoint,
        ...data
      })),
      aggregations: this.collector.calculateAggregations()
    };

    return JSON.stringify(summary, null, 2);
  }
}

export default ApiTestReporter;
