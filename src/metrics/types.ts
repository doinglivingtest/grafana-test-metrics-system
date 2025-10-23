/**
 * Type definitions for test metrics
 */

export type MetricType = 'counter' | 'gauge' | 'histogram' | 'summary';

export type TestStatus = 'passed' | 'failed' | 'skipped' | 'pending';

export type TestType = 'ui' | 'api' | 'unit' | 'integration' | 'e2e';

export interface MetricLabels {
  [key: string]: string | number;
}

export interface TestMetric {
  name: string;
  value: number;
  type: 'counter' | 'gauge' | 'histogram' | 'summary';
  labels: Record<string, string | number>;
  timestamp?: number; // ✅ optional now
  help?: string;
}


export interface TestResult {
  testName: string;
  testType: TestType;
  status: TestStatus;
  duration?: number;
  retries?: number;
  flaky?: boolean;
  memoryUsage?: number;
  error?: {
    message: string;
    stack?: string;
  };
  environment?: string;
  browser?: string;
  tags?: string[];
  metadata?: Record<string, any>;
}

export interface ApiTestResult {
  endpoint: string;
  method: string;
  statusCode: number;
  responseTime: number;
  success: boolean;
  payloadSize?: number;
  requestSize?: number;
  headers?: Record<string, string>;
  error?: string;
}

export interface UiTestResult extends TestResult {
  testType: 'ui';
  browser: string;
  viewport?: {
    width: number;
    height: number;
  };
  pageLoadTime?: number;
  screenshots?: number;
  videos?: number;
  networkRequests?: number;
}

export interface PipelineMetrics {
  pipelineName: string;
  buildNumber: number;
  duration: number;
  status: 'success' | 'failure' | 'cancelled';
  stages: PipelineStage[];
  triggeredBy?: string;
  branch?: string;
  commit?: string;
}

export interface PipelineStage {
  name: string;
  duration: number;
  status: 'success' | 'failure' | 'skipped';
  startTime: number;
  endTime: number;
}

export interface MetricsExporterConfig {
  prometheusUrl?: string;
  influxdbUrl?: string;
  influxdbToken?: string;
  influxdbOrg?: string;
  influxdbBucket?: string;
  pushInterval?: number;
  batchSize?: number;
  retryAttempts?: number;
}

export interface PrometheusMetric {
  name: string;
  help: string;
  type: MetricType;
  metrics: Array<{
    value: number;
    labels: MetricLabels;
    timestamp?: number;
  }>;
}

export interface InfluxDBPoint {
  measurement: string;
  tags: Record<string, string>;
  fields: Record<string, number | string | boolean>;
  timestamp: number;
}
