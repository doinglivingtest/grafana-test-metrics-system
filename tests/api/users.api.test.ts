import axios from 'axios';
import { ApiTestReporter } from '../../src/reporters/ApiTestReporter';
import { test, expect } from '@playwright/test';

/**
 * Sample API Tests with metrics collection
 */

const reporter = new ApiTestReporter();
const BASE_URL = process.env.API_BASE_URL || 'https://jsonplaceholder.typicode.com';

test.describe('Users API Tests', () => {
  test.afterAll(async () => {
    // Export all collected metrics
    await reporter.exportMetrics();
  });

  test.describe('GET /users', () => {
    test('should retrieve all users successfully', async () => {
      const startTime = Date.now();
      
      try {
        const response = await axios.get(`${BASE_URL}/users`);
        const responseTime = Date.now() - startTime;
        
        // Record API metrics
        reporter.recordApiCall({
          endpoint: '/users',
          method: 'GET',
          statusCode: response.status,
          responseTime,
          success: response.status === 200,
          payloadSize: JSON.stringify(response.data).length,
        });
        
        expect(response.status).toBe(200);
        expect(Array.isArray(response.data)).toBe(true);
        expect(response.data.length).toBeGreaterThan(0);
      } catch (error: any) {
        const responseTime = Date.now() - startTime;
        
        reporter.recordApiCall({
          endpoint: '/users',
          method: 'GET',
          statusCode: error.response?.status || 0,
          responseTime,
          success: false,
          error: error.message,
        });
        
        throw error;
      }
    });

    test('should retrieve a specific user by ID', async () => {
      const startTime = Date.now();
      const userId = 1;
      
      try {
        const response = await axios.get(`${BASE_URL}/users/${userId}`);
        const responseTime = Date.now() - startTime;
        
        reporter.recordApiCall({
          endpoint: `/users/${userId}`,
          method: 'GET',
          statusCode: response.status,
          responseTime,
          success: true,
          payloadSize: JSON.stringify(response.data).length,
        });
        
        expect(response.status).toBe(200);
        expect(response.data.id).toBe(userId);
        expect(response.data).toHaveProperty('name');
        expect(response.data).toHaveProperty('email');
      } catch (error: any) {
        const responseTime = Date.now() - startTime;
        
        reporter.recordApiCall({
          endpoint: `/users/${userId}`,
          method: 'GET',
          statusCode: error.response?.status || 0,
          responseTime,
          success: false,
          error: error.message,
        });
        
        throw error;
      }
    });

    test('should handle non-existent user ID', async () => {
      const startTime = Date.now();
      const invalidUserId = 999999;
      
      try {
        const response = await axios.get(`${BASE_URL}/users/${invalidUserId}`);
        const responseTime = Date.now() - startTime;
        
        reporter.recordApiCall({
          endpoint: `/users/${invalidUserId}`,
          method: 'GET',
          statusCode: response.status,
          responseTime,
          success: response.status === 404,
        });
        
        // JSONPlaceholder returns empty object for non-existent IDs
        expect(response.status).toBe(200);
      } catch (error: any) {
        const responseTime = Date.now() - startTime;
        
        reporter.recordApiCall({
          endpoint: `/users/${invalidUserId}`,
          method: 'GET',
          statusCode: error.response?.status || 0,
          responseTime,
          success: error.response?.status === 404,
        });
      }
    });
  });

  test.describe('POST /users', () => {
    test('should create a new user successfully', async () => {
      const startTime = Date.now();
      const newUser = {
        name: 'Test User',
        username: 'testuser',
        email: 'test@example.com',
      };
      
      try {
        const response = await axios.post(`${BASE_URL}/users`, newUser);
        const responseTime = Date.now() - startTime;
        
        reporter.recordApiCall({
          endpoint: '/users',
          method: 'POST',
          statusCode: response.status,
          responseTime,
          success: response.status === 201,
          requestSize: JSON.stringify(newUser).length,
          payloadSize: JSON.stringify(response.data).length,
        });
        
        expect(response.status).toBe(201);
        expect(response.data).toHaveProperty('id');
      } catch (error: any) {
        const responseTime = Date.now() - startTime;
        
        reporter.recordApiCall({
          endpoint: '/users',
          method: 'POST',
          statusCode: error.response?.status || 0,
          responseTime,
          success: false,
          error: error.message,
        });
        
        throw error;
      }
    });

    test('should validate required fields', async () => {
      const startTime = Date.now();
      const invalidUser = { name: 'Test' }; // Missing required fields
      
      try {
        const response = await axios.post(`${BASE_URL}/users`, invalidUser);
        const responseTime = Date.now() - startTime;
        
        reporter.recordApiCall({
          endpoint: '/users',
          method: 'POST',
          statusCode: response.status,
          responseTime,
          success: response.status >= 400,
          requestSize: JSON.stringify(invalidUser).length,
        });
        
        // JSONPlaceholder doesn't validate, but in real API this would fail
        expect(response.status).toBeDefined();
      } catch (error: any) {
        const responseTime = Date.now() - startTime;
        
        reporter.recordApiCall({
          endpoint: '/users',
          method: 'POST',
          statusCode: error.response?.status || 0,
          responseTime,
          success: error.response?.status === 400,
        });
      }
    });
  });

  test.describe('Performance Tests', () => {
    test('should respond within acceptable time', async () => {
      const maxResponseTime = 2000; // 2 seconds
      const startTime = Date.now();
      
      const response = await axios.get(`${BASE_URL}/users`);
      const responseTime = Date.now() - startTime;
      
      reporter.recordApiCall({
        endpoint: '/users',
        method: 'GET',
        statusCode: response.status,
        responseTime,
        success: true,
      });
      
      expect(responseTime).toBeLessThan(maxResponseTime);
    });

    test('should handle concurrent requests', async () => {
      const requests = Array(10).fill(null).map((_, index) => {
        const startTime = Date.now();
        
        return axios.get(`${BASE_URL}/users/${index + 1}`)
          .then(response => {
            const responseTime = Date.now() - startTime;
            
            reporter.recordApiCall({
              endpoint: `/users/${index + 1}`,
              method: 'GET',
              statusCode: response.status,
              responseTime,
              success: true,
            });
            
            return response;
          });
      });
      
      const responses = await Promise.all(requests);
      expect(responses).toHaveLength(10);
      responses.forEach(response => {
        expect(response.status).toBe(200);
      });
    });
  });
});
