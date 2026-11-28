// Test de charge k6 - gave_backend (Phase 4.2)
// Lancement :
//   k6 run -e BASE_URL=https://gave-backend-xxxxx.a.run.app loadtest/k6-load.js
//
// Montée : 10 -> 50 -> 100 -> 200 req/s, paliers de 2 min, puis descente.
// "ramping-arrival-rate" impose un débit en req/s (indépendant de la latence).

import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:8080";
const durationHealth = new Trend("duration_health");
const errorRate = new Rate("errors");

export const options = {
  scenarios: {
    montee_en_charge: {
      executor: "ramping-arrival-rate",
      startRate: 10,
      timeUnit: "1s",
      preAllocatedVUs: 100,
      maxVUs: 1000,
      stages: [
        { target: 10, duration: "1m" },    // échauffement
        { target: 50, duration: "2m" },
        { target: 100, duration: "3m" },
        { target: 200, duration: "3m" },   // pic
        { target: 200, duration: "3m" },   // maintien du pic
        { target: 10, duration: "2m" },    // descente (scale-in)
      ],
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],        // < 1 % d'erreurs
    http_req_duration: ["p(95)<800"],      // p95 < 800 ms
    errors: ["rate<0.01"],
  },
};

// Routes publiques de gave_backend (voir README) :
//   GET /api/articles, GET /api/categories : lisent PostgreSQL via Prisma
//   GET /health : teste la base ET le bucket (plus lourd, donc peu fréquent)
//   GET /       : route racine, sans base (référence)
export default function () {
  const r = Math.random();
  let path;
  if (r < 0.5) path = "/api/articles";
  else if (r < 0.8) path = "/api/categories";
  else if (r < 0.9) path = "/health";
  else path = "/";

  const res = http.get(`${BASE_URL}${path}`);
  if (path === "/health") durationHealth.add(res.timings.duration);
  const ok = check(res, { "status 200": (x) => x.status === 200 });
  errorRate.add(!ok);
  sleep(0.1);
}