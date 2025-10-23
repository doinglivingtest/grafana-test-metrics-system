# Test Metrics Monitoring with Grafana

## 📊 Overview
Production-ready test observability platform that collects, stores, and visualizes metrics from API tests, backend tests, and UI tests using Grafana, Prometheus, and InfluxDB.

## 🎯 Key Features

- **Comprehensive Test Metrics**: Track pass/fail rates, execution time, flakiness, and trends
- **Multi-Layer Testing**: API, Backend (Unit/Integration), and UI (E2E) test metrics
- **Real-time Dashboards**: Live Grafana dashboards with custom visualizations
- **Alert System**: Automated alerts for test failures, degradation, and anomalies
- **Historical Analysis**: Long-term metric storage and trend analysis
- **CI/CD Integration**: Seamless integration with Jenkins, GitHub Actions, GitLab CI
- **Performance Tracking**: Response times, resource usage, and bottleneck identification

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Test Execution Layer                  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐              │
│  │ UI Tests │  │API Tests │  │  Backend │              │
│  │(Playwright)  │(REST/GQL)│  │  Tests   │              │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘              │
└───────┼─────────────┼─────────────┼──────────────────────┘
        │             │             │
        ▼             ▼             ▼
┌─────────────────────────────────────────────────────────┐
│              Metrics Collection Layer                    │
│  ┌──────────────────────────────────────────────┐       │
│  │  Custom Metrics Reporter (TypeScript)        │       │
│  │  - Collects test results                     │       │
│  │  - Calculates metrics                        │       │
│  │  - Formats for time-series DB                │       │
│  └──────────┬────────────────────────┬──────────┘       │
└─────────────┼────────────────────────┼──────────────────┘
              │                        │
              ▼                        ▼
      ┌──────────────┐        ┌──────────────┐
      │  Prometheus  │        │   InfluxDB   │
      │  (Metrics)   │        │ (Time-Series)│
      └──────┬───────┘        └──────┬───────┘
             │                       │
             └───────────┬───────────┘
                         ▼
                 ┌──────────────┐
                 │   Grafana    │
                 │ (Dashboards) │
                 └──────────────┘
```

## 📁 Project Structure

```
test-metrics-grafana/
├── docker/
│   ├── docker-compose.yml              # All services orchestration
│   ├── prometheus/
│   │   └── prometheus.yml              # Prometheus configuration
│   ├── grafana/
│   │   ├── provisioning/
│   │   │   ├── datasources/            # Auto-provision datasources
│   │   │   └── dashboards/             # Auto-provision dashboards
│   │   └── dashboards/
│   │       ├── ui-tests-dashboard.json
│   │       ├── api-tests-dashboard.json
│   │       ├── backend-tests-dashboard.json
│   │       └── overview-dashboard.json
│   └── influxdb/
│       └── init.sh                     # InfluxDB initialization
├── src/
│   ├── metrics/
│   │   ├── MetricsCollector.ts         # Base metrics collector
│   │   ├── PrometheusExporter.ts       # Prometheus metrics exporter
│   │   ├── InfluxDBExporter.ts         # InfluxDB metrics exporter
│   │   └── types.ts                    # Metric type definitions
│   ├── reporters/
│   │   ├── PlaywrightReporter.ts       # Custom Playwright reporter
│   │   ├── JestReporter.ts             # Custom Jest reporter
│   │   └── ApiTestReporter.ts          # API test reporter
│   └── utils/
│       ├── MetricsCalculator.ts        # Metrics calculations
│       └── AlertManager.ts             # Alert management
├── tests/
│   ├── api/
│   │   ├── users.api.test.ts
│   │   └── products.api.test.ts
│   ├── backend/
│   │   ├── unit/
│   │   └── integration/
│   └── ui/
│       ├── search.spec.ts
│       └── checkout.spec.ts
├── config/
│   ├── metrics.config.ts               # Metrics configuration
│   └── alerts.config.ts                # Alert rules configuration
├── scripts/
│   ├── setup.sh                        # Initial setup script
│   ├── start-monitoring.sh             # Start all services
│   └── generate-sample-data.sh         # Generate sample metrics
├── .env.example                        # Environment variables template
├── package.json
├── tsconfig.json
└── README.md
```

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 18+
- npm or yarn

### Setup

```bash
# Clone repository
git clone <repo-url>
cd test-metrics-grafana

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Start all services
./scripts/start-monitoring.sh

# Or manually with docker-compose
cd docker
docker-compose up -d
```

### Access Services

- **Grafana**: http://localhost:3000 (admin/admin)
- **Prometheus**: http://localhost:9090
- **InfluxDB**: http://localhost:8086

## 📈 Metrics Tracked

### UI Test Metrics
- Total tests executed
- Pass/Fail/Skip counts
- Test execution duration
- Page load times
- Test flakiness rate
- Browser-specific metrics
- Screenshot/video capture rate
- Memory usage per test

### API Test Metrics
- Response times (p50, p95, p99)
- Success/failure rates by endpoint
- Status code distribution
- Payload sizes
- Retry counts
- Timeout occurrences
- Endpoint availability

### Backend Test Metrics
- Unit test coverage
- Integration test duration
- Test suite execution time
- Code coverage trends
- Failed assertions
- Mock/stub usage
- Database query performance

### Cross-Cutting Metrics
- CI/CD pipeline duration
- Test environment health
- Resource utilization
- Parallel execution efficiency
- Test data generation time
- Flaky test identification
- Test maintenance indicators

## 📊 Dashboard Examples

### Overview Dashboard
- Total test execution trends
- Success rate across all test types
- Average execution time
- Top 10 slowest tests
- Flakiness heatmap
- Daily test runs

### API Tests Dashboard
- Endpoint response time graphs
- Error rate by endpoint
- Request/response size trends
- API availability uptime
- Rate limiting metrics
- Authentication success rates

### UI Tests Dashboard
- Browser performance comparison
- Page load time distribution
- Visual regression counts
- Element interaction times
- Network request waterfall
- JavaScript error tracking

### Backend Tests Dashboard
- Code coverage timeline
- Test suite duration trends
- Unit vs Integration test ratio
- Database test performance
- Mock service latency
- Assertion failure analysis

## 🔔 Alerting

### Pre-configured Alerts
- Test success rate drops below 95%
- Average test duration increases by 50%
- Flaky tests exceed threshold
- API endpoint response time > 2s
- Test failures in production pipeline
- Coverage drops below target

### Alert Channels
- Slack notifications
- Email alerts
- PagerDuty integration
- Webhook triggers

## 🔧 Configuration

### Environment Variables
```env
# Grafana
GRAFANA_PORT=3000
GRAFANA_ADMIN_USER=admin
GRAFANA_ADMIN_PASSWORD=admin

# Prometheus
PROMETHEUS_PORT=9090

# InfluxDB
INFLUXDB_PORT=8086
INFLUXDB_DB=test_metrics
INFLUXDB_USER=admin
INFLUXDB_PASSWORD=admin123

# Metrics
METRICS_RETENTION_DAYS=90
METRICS_PUSH_INTERVAL=10
```

## 🧪 Running Tests with Metrics

### UI Tests
```bash
npm run test:ui              # Run with metrics collection
npm run test:ui:headed       # Headed mode with metrics
```

### API Tests
```bash
npm run test:api             # API tests with metrics
npm run test:api:load        # Load tests with metrics
```

### Backend Tests
```bash
npm run test:unit            # Unit tests with coverage
npm run test:integration     # Integration tests
npm run test:all             # All backend tests
```

## 📝 Custom Metrics

### Adding Custom Metrics

```typescript
import { MetricsCollector } from './src/metrics/MetricsCollector';

const collector = new MetricsCollector();

// Record custom metric
collector.recordMetric({
  name: 'custom_test_metric',
  value: 123,
  labels: {
    testType: 'integration',
    environment: 'staging'
  },
  timestamp: Date.now()
});
```

## 🔍 Querying Metrics

### Prometheus Queries
```promql
# Test success rate
sum(rate(tests_passed[5m])) / sum(rate(tests_total[5m]))

# Average test duration
avg(test_duration_seconds)

# Flaky test count
count(test_flakiness_rate > 0.1)
```

### InfluxDB Queries
```sql
SELECT mean("duration") FROM "test_results" 
WHERE time > now() - 24h 
GROUP BY time(1h), "test_type"
```

## 🏢 Production Considerations

### Security
- Enable authentication on all services
- Use secure passwords
- Configure network policies
- Enable HTTPS/TLS
- Implement RBAC in Grafana

### Scalability
- Use external data stores (not in-container)
- Configure retention policies
- Set up data aggregation
- Implement metric sampling for high-volume

### High Availability
- Deploy Grafana in HA mode
- Use Prometheus federation
- Configure InfluxDB clustering
- Implement backup strategies

### Performance
- Optimize query performance
- Configure appropriate scrape intervals
- Use recording rules for complex queries
- Implement caching strategies

## 📚 Best Practices

1. **Consistent Labeling**: Use consistent labels across all metrics
2. **Meaningful Names**: Use descriptive metric names
3. **Granular Tracking**: Track at appropriate granularity
4. **Documentation**: Document custom metrics and dashboards
5. **Regular Review**: Review and update dashboards regularly
6. **Alert Tuning**: Continuously tune alert thresholds
7. **Data Retention**: Balance storage vs. historical needs

## 🤝 Contributing

See CONTRIBUTING.md for guidelines on:
- Adding new metrics
- Creating custom dashboards
- Extending reporters
- Adding new alert rules

## 📖 Documentation

- [Metrics API Reference](docs/metrics-api.md)
- [Dashboard Creation Guide](docs/dashboard-guide.md)
- [Alert Configuration](docs/alerts.md)
- [Integration Guide](docs/integrations.md)

## 🐛 Troubleshooting

See [TROUBLESHOOTING.md](TROUBLESHOOTING.md) for common issues and solutions.

## 📄 License

MIT License - See LICENSE file for details
