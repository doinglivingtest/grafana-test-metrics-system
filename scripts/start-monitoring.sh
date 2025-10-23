#!/bin/bash

###############################################################################
# Start Monitoring Stack
# This script starts all monitoring services (Grafana, Prometheus, InfluxDB)
###############################################################################

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Script directory
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
DOCKER_DIR="$PROJECT_ROOT/docker"

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}  Test Metrics Monitoring Setup${NC}"
echo -e "${BLUE}========================================${NC}\n"

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo -e "${RED}❌ Docker is not installed${NC}"
    echo "Please install Docker: https://docs.docker.com/get-docker/"
    exit 1
fi

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo -e "${RED}❌ Docker Compose is not installed${NC}"
    echo "Please install Docker Compose: https://docs.docker.com/compose/install/"
    exit 1
fi

# Check if .env file exists
if [ ! -f "$PROJECT_ROOT/.env" ]; then
    echo -e "${YELLOW}⚠️  .env file not found. Creating from .env.example...${NC}"
    if [ -f "$PROJECT_ROOT/.env.example" ]; then
        cp "$PROJECT_ROOT/.env.example" "$PROJECT_ROOT/.env"
        echo -e "${GREEN}✓ Created .env file${NC}"
    else
        echo -e "${RED}❌ .env.example file not found${NC}"
        exit 1
    fi
fi

# Load environment variables
source "$PROJECT_ROOT/.env"

# Create necessary directories
echo -e "${BLUE}Creating directories...${NC}"
mkdir -p "$PROJECT_ROOT/test-results"
mkdir -p "$PROJECT_ROOT/reports"
mkdir -p "$PROJECT_ROOT/test-results/screenshots"
echo -e "${GREEN}✓ Directories created${NC}\n"

# Navigate to docker directory
cd "$DOCKER_DIR"

# Stop any existing containers
echo -e "${BLUE}Stopping existing containers...${NC}"
docker-compose down 2>/dev/null || true
echo -e "${GREEN}✓ Existing containers stopped${NC}\n"

# Pull latest images
echo -e "${BLUE}Pulling latest Docker images...${NC}"
docker-compose pull
echo -e "${GREEN}✓ Images pulled${NC}\n"

# Start services
echo -e "${BLUE}Starting monitoring services...${NC}"
docker-compose -f docker-compose.simple.yml up -d

# Wait for services to be ready
echo -e "\n${BLUE}Waiting for services to start...${NC}"
sleep 10

# Health checks
echo -e "\n${BLUE}Checking service health...${NC}\n"

# Check Grafana
if curl -s http://localhost:${GRAFANA_PORT:-3000}/api/health > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Grafana is running${NC} - http://localhost:${GRAFANA_PORT:-3000}"
    echo -e "  Credentials: ${GRAFANA_ADMIN_USER:-admin} / ${GRAFANA_ADMIN_PASSWORD:-admin}"
else
    echo -e "${RED}✗ Grafana is not responding${NC}"
fi

# Check Prometheus
if curl -s http://localhost:${PROMETHEUS_PORT:-9090}/-/healthy > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Prometheus is running${NC} - http://localhost:${PROMETHEUS_PORT:-9090}"
else
    echo -e "${RED}✗ Prometheus is not responding${NC}"
fi

# Check InfluxDB
if curl -s http://localhost:${INFLUXDB_PORT:-8086}/health > /dev/null 2>&1; then
    echo -e "${GREEN}✓ InfluxDB is running${NC} - http://localhost:${INFLUXDB_PORT:-8086}"
else
    echo -e "${RED}✗ InfluxDB is not responding${NC}"
fi

# Check Pushgateway
if curl -s http://localhost:9091/-/healthy > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Pushgateway is running${NC} - http://localhost:9091"
else
    echo -e "${YELLOW}⚠️  Pushgateway is not responding${NC}"
fi

# Check Alertmanager
if curl -s http://localhost:9093/-/healthy > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Alertmanager is running${NC} - http://localhost:9093"
else
    echo -e "${YELLOW}⚠️  Alertmanager is not responding${NC}"
fi

echo -e "\n${BLUE}========================================${NC}"
echo -e "${GREEN}✓ Monitoring stack started successfully!${NC}"
echo -e "${BLUE}========================================${NC}\n"

echo -e "${YELLOW}📊 Access your dashboards:${NC}"
echo -e "   Grafana:      http://localhost:${GRAFANA_PORT:-3000}"
echo -e "   Prometheus:   http://localhost:${PROMETHEUS_PORT:-9090}"
echo -e "   InfluxDB:     http://localhost:${INFLUXDB_PORT:-8086}"
echo -e "   Alertmanager: http://localhost:9093"
echo -e ""

echo -e "${YELLOW}🔍 View logs:${NC}"
echo -e "   All services: docker-compose logs -f"
echo -e "   Grafana:      docker-compose logs -f grafana"
echo -e "   Prometheus:   docker-compose logs -f prometheus"
echo -e ""

echo -e "${YELLOW}⚙️  Run tests with metrics:${NC}"
echo -e "   npm run test:ui    - Run UI tests"
echo -e "   npm run test:api   - Run API tests"
echo -e "   npm run test:unit  - Run unit tests"
echo -e ""

echo -e "${YELLOW}🛑 Stop services:${NC}"
echo -e "   npm run docker:down"
echo -e ""
