import { Reporter, FullConfig, Suite, TestCase, TestResult, FullResult } from '@playwright/test/reporter';
import { MetricsCollector } from '../metrics/MetricsCollector';
import { PrometheusExporter } from '../metrics/PrometheusExporter';
import { InfluxDBExporter } from '../metrics/InfluxDBExporter';
import { TestResult as MetricTestResult } from '../metrics/types';

/**
 * PlaywrightReporter - Custom reporter that collects and exports UI test metrics
 */
export class PlaywrightMetricsReporter implements Reporter {
  private collector: MetricsCollector;
  private prometheusExporter: PrometheusExporter;
  private influxExporter: InfluxDBExporter;
  private startTime: number = 0;
  private testResults: Map<string, TestResult> = new Map();

  constructor() {
    this.collector = new MetricsCollector('ui-tests');
    
    // Initialize exporters with environment variables
    const config = {
      prometheusUrl: process.env.PROMETHEUS_PUSHGATEWAY_URL || 'http://localhost:9091',
      influxdbUrl: process.env.INFLUXDB_URL || 'http://localhost:8086',
      influxdbToken: process.env.INFLUXDB_TOKEN || '',
      influxdbOrg: process.env.INFLUXDB_ORG || 'test-metrics',
      influxdbBucket: process.env.INFLUXDB_BUCKET || 'test_metrics',
    };

    this.prometheusExporter = new PrometheusExporter(config, 'ui-tests');
    this.influxExporter = new InfluxDBExporter(config);
  }

  /**
   * Called once before running tests
   */
  onBegin(config: FullConfig, suite: Suite): void {
    this.startTime = Date.now();
    console.log('\n🔍 Starting UI test execution with metrics collection...\n');

    // Record test suite start
    this.collector.recordMetric('test_suite_started', 1, 'counter', {
      suite_name: 'ui_tests',
      total_tests: suite.allTests().length
    });
  }

  /**
   * Called after a test has been finished
   */
  onTestEnd(test: TestCase, result: TestResult): void {
    this.testResults.set(test.id, result);

    // Extract test information
    const testName = test.title;
    const testFile = test.location.file;
    const status = result.status;
    const duration = result.duration;
    const retries = result.retry;

    // Determine if test is flaky (passed after retries)
    const isFlaky = retries > 0 && status === 'passed';

    // Get browser name from project
    const browser = test.parent.project()?.name || 'unknown';

    // Create metric test result
    const metricResult: MetricTestResult = {
      testName,
      testType: 'ui',
      status: status as any,
      duration,
      retries,
      flaky: isFlaky,
      browser,
      environment: process.env.TEST_ENV || 'local',
      tags: test.tags,
    };

    // Add error info if failed
    if (result.error) {
      metricResult.error = {
        message: result.error.message || 'Unknown error',
        stack: result.error.stack,
      };
    }

    // Record the test result
    this.collector.recordTestResult(metricResult);

    // Record UI-specific metrics
    const pageLoadTime = this.extractPageLoadTime(result);
    if (pageLoadTime) {
      this.collector.recordUiMetrics(
        testFile,
        pageLoadTime,
        browser
      );
    }

    // Record screenshots and videos
    if (result.attachments.length > 0) {
      const screenshots = result.attachments.filter(a => a.name === 'screenshot').length;
      const videos = result.attachments.filter(a => a.name === 'video').length;

      this.collector.recordMetric('ui_screenshots_captured', screenshots, 'counter', {
        test_name: testName,
        browser
      });

      this.collector.recordMetric('ui_videos_captured', videos, 'counter', {
        test_name: testName,
        browser
      });
    }

    // Record timeout if occurred
    if (result.status === 'timedOut') {
      this.collector.recordMetric('ui_test_timeouts_total', 1, 'counter', {
        test_name: testName,
        browser
      });
    }

    // Log progress
    const emoji = status === 'passed' ? '✓' : status === 'failed' ? '✗' : '⊘';
    console.log(`${emoji} ${testName} [${duration}ms] ${isFlaky ? '(flaky)' : ''}`);
  }

  /**
   * Called after all tests have been run
   */
  async onEnd(result: FullResult): Promise<void> {
    const totalDuration = Date.now() - this.startTime;

    console.log('\n📊 Generating test metrics...\n');

    // Calculate aggregations
    const aggregations = this.collector.calculateAggregations();

    // Record suite-level metrics
    this.collector.recordMetric('test_suite_duration_seconds', totalDuration / 1000, 'gauge', {
      suite_name: 'ui_tests'
    });

    this.collector.recordMetric('test_suite_status', result.status === 'passed' ? 1 : 0, 'gauge', {
      suite_name: 'ui_tests',
      status: result.status
    });

    // Record browser-specific aggregations
    const browserStats = this.calculateBrowserStats();
    browserStats.forEach(stats => {
      this.collector.recordMetric('ui_browser_test_count', stats.total, 'gauge', {
        browser: stats.browser
      });
      this.collector.recordMetric('ui_browser_pass_rate', stats.passRate, 'gauge', {
        browser: stats.browser
      });
    });

    // Export metrics
    try {
      const allMetrics = this.collector.getAllMetrics();

      // Push to Prometheus
      await this.prometheusExporter.pushMetrics(allMetrics);

      // Write to InfluxDB
      await this.influxExporter.writeMetrics(allMetrics);

      // Display summary
      console.log('📈 Test Metrics Summary:');
      console.log(`   Total Tests: ${aggregations.summary.total_tests}`);
      console.log(`   Passed: ${aggregations.summary.passed}`);
      console.log(`   Failed: ${aggregations.summary.failed}`);
      console.log(`   Success Rate: ${aggregations.summary.success_rate.toFixed(2)}%`);
      console.log(`   Total Duration: ${(totalDuration / 1000).toFixed(2)}s`);
      
      if (aggregations.timing) {
        console.log(`   Avg Duration: ${aggregations.timing.avg_duration.toFixed(2)}s`);
        console.log(`   P95 Duration: ${aggregations.timing.p95.toFixed(2)}s`);
      }

      if (aggregations.flakiness.flaky_tests > 0) {
        console.log(`   ⚠️  Flaky Tests: ${aggregations.flakiness.flaky_tests}`);
      }

      console.log('\n✅ Metrics successfully exported to Prometheus and InfluxDB\n');
    } catch (error) {
      console.error('❌ Failed to export metrics:', error);
    }
  }

  /**
   * Extract page load time from test result (if available)
   */
  private extractPageLoadTime(result: TestResult): number | null {
    // Check if there's timing information in steps
    const navigationStep = result.steps.find(step => 
      step.title.includes('navigate') || step.title.includes('goto')
    );

    return navigationStep ? navigationStep.duration : null;
  }

  /**
   * Calculate browser-specific statistics
   */
  private calculateBrowserStats(): Array<{ browser: string; total: number; passed: number; passRate: number }> {
    const browserMap = new Map<string, { total: number; passed: number }>();

    this.testResults.forEach((result, testId) => {
      const browser = result.workerIndex !== undefined ? 'chromium' : 'unknown'; // Simplified
      
      if (!browserMap.has(browser)) {
        browserMap.set(browser, { total: 0, passed: 0 });
      }

      const stats = browserMap.get(browser)!;
      stats.total++;
      if (result.status === 'passed') {
        stats.passed++;
      }
    });

    return Array.from(browserMap.entries()).map(([browser, stats]) => ({
      browser,
      total: stats.total,
      passed: stats.passed,
      passRate: stats.total > 0 ? (stats.passed / stats.total) * 100 : 0,
    }));
  }

  /**
   * Called when a test is skipped
   */
  onTestSkip(test: TestCase, result: TestResult): void {
    this.collector.recordMetric('ui_tests_skipped_total', 1, 'counter', {
      test_name: test.title,
      reason: 'skipped'
    });
  }

  /**
   * Called on error
   */
  onError(error: Error): void {
    this.collector.recordMetric('ui_test_errors_total', 1, 'counter', {
      error_type: error.name,
      error_message: error.message
    });
  }
}

export default PlaywrightMetricsReporter;
