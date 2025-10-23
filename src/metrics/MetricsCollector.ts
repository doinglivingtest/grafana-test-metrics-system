import { TestMetric, MetricType, TestResult, MetricLabels } from './types';

/**
 * MetricsCollector - Base class for collecting test metrics
 * Handles metric creation, aggregation, and storage
 */
export class MetricsCollector {
  private metrics: Map<string, TestMetric[]> = new Map();
  private startTime: number = Date.now();
  
  constructor(private jobName: string = 'default') {}

  /**
   * Record a single metric
   */
  recordMetric(
    name: string,
    value: number,
    type: MetricType = 'gauge',
    labels: MetricLabels = {}
  ): void {
    const metric: TestMetric = {
      name,
      value,
      type,
      labels: { ...labels, job: this.jobName },
      timestamp: Date.now()
    };

    if (!this.metrics.has(name)) {
      this.metrics.set(name, []);
    }
    this.metrics.get(name)!.push(metric);
  }

  /**
   * Record test result and derive multiple metrics
   */
  recordTestResult(result: TestResult): void {
    const baseLabels: MetricLabels = {
      test_name: result.testName,
      test_type: result.testType,
      status: result.status,
      environment: result.environment || 'unknown'
    };

    // Total tests counter
    this.recordMetric('tests_total', 1, 'counter', baseLabels);

    // Status-specific counters
    if (result.status === 'passed') {
      this.recordMetric('tests_passed_total', 1, 'counter', baseLabels);
    } else if (result.status === 'failed') {
      this.recordMetric('tests_failed_total', 1, 'counter', baseLabels);
      this.recordMetric('test_failures', 1, 'gauge', {
        ...baseLabels,
        error_message: result.error?.message || 'unknown'
      });
    } else if (result.status === 'skipped') {
      this.recordMetric('tests_skipped_total', 1, 'counter', baseLabels);
    }

    // Duration metric
    if (result.duration) {
      this.recordMetric('test_duration_seconds', result.duration / 1000, 'gauge', baseLabels);
    }

    // Retry count
    if (result.retries) {
      this.recordMetric('test_retries_total', result.retries, 'counter', baseLabels);
    }

    // Flakiness indicator
    if (result.flaky) {
      this.recordMetric('test_flakiness_rate', 1, 'gauge', baseLabels);
    }

    // Memory usage
    if (result.memoryUsage) {
      this.recordMetric('test_memory_usage_mb', result.memoryUsage, 'gauge', baseLabels);
    }
  }

  /**
   * Record API-specific metrics
   */
  recordApiMetrics(
    endpoint: string,
    responseTime: number,
    statusCode: number,
    success: boolean,
    payloadSize?: number
  ): void {
    const labels: MetricLabels = {
      endpoint,
      status_code: statusCode.toString(),
      method: 'GET' // Can be parameterized
    };

    // Response time
    this.recordMetric('api_response_time_seconds', responseTime / 1000, 'histogram', labels);

    // Success/failure
    if (success) {
      this.recordMetric('api_requests_successful_total', 1, 'counter', labels);
    } else {
      this.recordMetric('api_requests_failed_total', 1, 'counter', labels);
      this.recordMetric('api_errors_total', 1, 'counter', labels);
    }

    // Payload size
    if (payloadSize) {
      this.recordMetric('api_payload_size_bytes', payloadSize, 'gauge', labels);
    }

    // Calculate success rate
    const successRate = success ? 1 : 0;
    this.recordMetric('api_success_rate', successRate, 'gauge', labels);
  }

  /**
   * Record UI-specific metrics
   */
  recordUiMetrics(
    pageName: string,
    pageLoadTime: number,
    browser: string,
    viewport?: { width: number; height: number }
  ): void {
    const labels: MetricLabels = {
      page: pageName,
      browser
    };

    // Page load time
    this.recordMetric('ui_page_load_time_seconds', pageLoadTime / 1000, 'histogram', labels);

    // Viewport metrics
    if (viewport) {
      this.recordMetric('ui_viewport_width', viewport.width, 'gauge', labels);
      this.recordMetric('ui_viewport_height', viewport.height, 'gauge', labels);
    }
  }

  /**
   * Record CI/CD pipeline metrics
   */
  recordPipelineMetrics(
    pipelineName: string,
    duration: number,
    status: string,
    stage?: string
  ): void {
    const labels: MetricLabels = {
      pipeline: pipelineName,
      status,
      ...(stage && { stage })
    };

    this.recordMetric('ci_pipeline_duration_seconds', duration / 1000, 'gauge', labels);
    this.recordMetric('ci_pipeline_runs_total', 1, 'counter', labels);

    if (status === 'success') {
      this.recordMetric('ci_pipeline_success_total', 1, 'counter', labels);
    } else {
      this.recordMetric('ci_pipeline_failures_total', 1, 'counter', labels);
    }
  }

  /**
   * Calculate aggregated metrics
   */
  calculateAggregations(): Record<string, any> {
    const aggregations: Record<string, any> = {};
    const totalDuration = Date.now() - this.startTime;

    // Calculate test summary
    const testMetrics = this.getMetricsByPrefix('tests_');
    const totalTests = this.sumMetricValues('tests_total');
    const passedTests = this.sumMetricValues('tests_passed_total');
    const failedTests = this.sumMetricValues('tests_failed_total');

    aggregations.summary = {
      total_tests: totalTests,
      passed: passedTests,
      failed: failedTests,
      success_rate: totalTests > 0 ? (passedTests / totalTests) * 100 : 0,
      total_duration_ms: totalDuration
    };

    // Calculate average durations
    const durations = this.getMetricValues('test_duration_seconds');
    if (durations.length > 0) {
      aggregations.timing = {
        avg_duration: this.average(durations),
        min_duration: Math.min(...durations),
        max_duration: Math.max(...durations),
        p50: this.percentile(durations, 0.5),
        p95: this.percentile(durations, 0.95),
        p99: this.percentile(durations, 0.99)
      };
    }

    // Calculate flakiness
    const flakyCount = this.sumMetricValues('test_flakiness_rate');
    aggregations.flakiness = {
      flaky_tests: flakyCount,
      flakiness_rate: totalTests > 0 ? (flakyCount / totalTests) * 100 : 0
    };

    return aggregations;
  }

  /**
   * Get all metrics
   */
  getAllMetrics(): TestMetric[] {
    const allMetrics: TestMetric[] = [];
    this.metrics.forEach(metrics => {
      allMetrics.push(...metrics);
    });
    return allMetrics;
  }

  /**
   * Get metrics by name
   */
  getMetrics(name: string): TestMetric[] {
    return this.metrics.get(name) || [];
  }

  /**
   * Get metrics by prefix
   */
  getMetricsByPrefix(prefix: string): TestMetric[] {
    const matchingMetrics: TestMetric[] = [];
    this.metrics.forEach((metrics, name) => {
      if (name.startsWith(prefix)) {
        matchingMetrics.push(...metrics);
      }
    });
    return matchingMetrics;
  }

  /**
   * Get metric values for calculations
   */
  private getMetricValues(name: string): number[] {
    const metrics = this.getMetrics(name);
    return metrics.map(m => m.value);
  }

  /**
   * Sum all values for a metric
   */
  private sumMetricValues(name: string): number {
    const values = this.getMetricValues(name);
    return values.reduce((sum, val) => sum + val, 0);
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
   * Clear all metrics
   */
  clear(): void {
    this.metrics.clear();
    this.startTime = Date.now();
  }

  /**
   * Export metrics as JSON
   */
  toJSON(): string {
    return JSON.stringify({
      job: this.jobName,
      timestamp: Date.now(),
      metrics: Array.from(this.metrics.entries()).map(([name, metrics]) => ({
        name,
        values: metrics
      })),
      aggregations: this.calculateAggregations()
    }, null, 2);
  }
}
