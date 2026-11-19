// Test de charge "dur" k6 - gave_backend
// Le pic est réglable avec PEAK (req/s). Exemples :
//   docker run --rm -i -e BASE_URL=https://gave-backend-190425491239.europe-west1.run.app \
//     -e PEAK=600 grafana/k6 run - < loadtest/k6-stress.js
//
// Durée : 13 min. Paliers : 25 % -> 50 % -> 100 % du pic, pic tenu 4 min, descente.
// Si le résumé affiche "dropped_iterations", le générateur de charge (Cloud Shell)
// est saturé : les chiffres ne mesurent plus Cloud Run.

import http from "k6/http";
import { check } from "k6";
import { Rate } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:8080";
const PEAK = parseInt(__ENV.PEAK || "600", 10);
const errorRate = new Rate("errors");

export const options = {
  scenarios: {
    stress: {
      executor: "ramping-arrival-rate",
      startRate: 20,
      timeUnit: "1s",
      preAllocatedVUs: 200,
      maxVUs: 2000,
      stages: [
        { target: 50, duration: "1m" },
        { target: Math.round(PEAK * 0.25), duration: "2m" },
        { target: Math.round(PEAK * 0.5), duration: "2m" },
        { target: PEAK, duration: "2m" },
        { target: PEAK, duration: "4m" },   
        { target: 20, duration: "2m" },     
      ],
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<1000"],
    errors: ["rate<0.02"],
  },
};

export default function () {
  const r = Math.random();
  let path;
  if (r < 0.5) path = "/api/articles";
  else if (r < 0.8) path = "/api/categories";
  else if (r < 0.9) path = "/health";
  else path = "/";

  const res = http.get(`${BASE_URL}${path}`);
  errorRate.add(!check(res, { "status 200": (x) => x.status === 200 }));
}
