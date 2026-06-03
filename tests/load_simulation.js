import http from 'k6/http';
import { check, sleep } from 'k6';

// 1. Define the load profile shape (Ramp-up, Plateau, Cool-down)
export const options = {
  stages: [
    { duration: '10s', target: 15 }, // Ramp up from 0 to 15 Virtual Users (VUs)
    { duration: '30s', target: 15 }, // Hold steady at 15 concurrent workers
    { duration: '5s', target: 0 },  // Clean ramp down to 0
  ],
  thresholds: {
    http_req_failed: ['rate<0.25'], // Accept a higher error threshold since we inject chaos failures
  },
};

const BASE_URL = 'http://127.0.0.1:3000/api/v1';

export default function () {
  // Generate random account identifiers to mimic real user diversity
  const accountId = `acc_${Math.floor(Math.random() * 90000) + 10000}`;
  
  // Decide dynamically whether to inject a chaos anomaly (20% probability)
  const rollDice = Math.random();
  let headers = { 'Content-Type': 'application/json' };

  if (rollDice < 0.10) {
    // 10% chance to force downstream ledger latency
    headers['x-chaos-mode'] = 'latency';
  } else if (rollDice < 0.20) {
    // 10% chance to simulate a severe database timeout failure
    headers['x-chaos-mode'] = 'failure';
  }

  // --- WORKLOAD DISTRIBUTION ---
  const routeSelector = Math.random();

  if (routeSelector < 0.40) {
    // Scenario A: Check Account Balance (40% of traffic)
    const res = http.get(`${BASE_URL}/balance/${accountId}`, { headers });
    
    if (!headers['x-chaos-mode']) {
      check(res, { 'balance returns 200': (r) => r.status === 200 });
    } else if (headers['x-chaos-mode'] === 'failure') {
      check(res, { 'chaos failure returns 500': (r) => r.status === 500 });
    }

  } else if (routeSelector < 0.70) {
    // Scenario B: Read Transaction History (30% of traffic)
    const res = http.get(`${BASE_URL}/history/${accountId}`, { headers });
    
    if (!headers['x-chaos-mode']) {
      check(res, { 'history returns 200': (r) => r.status === 200 });
    }

  } else {
    // Scenario C: Perform Ledger Transfer (30% of traffic)
    const payload = JSON.stringify({
      amount: Math.floor(Math.random() * 400) + 10,
      source: 'savings',
      destination: 'checking',
    });
    
    const res = http.post(`${BASE_URL}/transfer`, payload, { headers });
    
    if (!headers['x-chaos-mode']) {
      check(res, { 'transfer returns 200': (r) => r.status === 200 });
    }
  }

  // Pacing control: wait 1 second between virtual user iterations
  sleep(1);
}
