// Test de charge k6 - routes PRIVEES de gave_backend (authentification Firebase)
//
// Prérequis : 3 à 10 comptes de test créés dans Firebase (Authentication > Users > Add user).
//
// Lancement (Cloud Shell) :
//   docker run --rm -i \
//     -e BASE_URL=https://gave-backend-190425491239.europe-west1.run.app \
//     -e WEB_API_KEY=VOTRE_CLE_WEB_FIREBASE \
//     -e TEST_USERS="loadtest1@example.com:MotDePasse1,loadtest2@example.com:MotDePasse2,loadtest3@example.com:MotDePasse3" \
//     -e PEAK=300 \
//     grafana/k6 run - < loadtest/k6-private.js
//
// Options : WITH_ORDERS=1 ajoute de rares créations de commandes (shipping_address = "LOADTEST").
// PEAK = nombre d'itérations/s au pic (une itération = 1 à 3 requêtes).
// Ne mettez ni virgule ni espace dans les mots de passe de test.

import http from "k6/http";
import { check } from "k6";
import { Rate } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:8080";
const API_KEY = __ENV.WEB_API_KEY;
const PEAK = parseInt(__ENV.PEAK || "300", 10);
const WITH_ORDERS = __ENV.WITH_ORDERS === "1";
const USERS = (__ENV.TEST_USERS || "")
  .split(",")
  .filter(Boolean)
  .map((s) => {
    const i = s.indexOf(":");
    return { email: s.slice(0, i), password: s.slice(i + 1) };
  });

const errors = new Rate("errors");
const writeErrors = new Rate("write_errors");

export const options = {
  scenarios: {
    prive: {
      executor: "ramping-arrival-rate",
      startRate: 10,
      timeUnit: "1s",
      preAllocatedVUs: 200,
      maxVUs: 2000,
      stages: [
        { target: 30, duration: "1m" },
        { target: Math.round(PEAK * 0.25), duration: "2m" },
        { target: Math.round(PEAK * 0.5), duration: "2m" },
        { target: PEAK, duration: "2m" },
        { target: PEAK, duration: "4m" }, // pic tenu
        { target: 10, duration: "2m" },   // descente
      ],
    },
  },
  thresholds: {
    errors: ["rate<0.02"],
    write_errors: ["rate<0.05"],
    http_req_duration: ["p(95)<1500"],
  },
};

function jsonHeaders(token) {
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

function parse(res) {
  try {
    return JSON.parse(res.body);
  } catch (e) {
    return null;
  }
}

function extractId(res) {
  const b = parse(res);
  if (!b) return null;
  const c = [b.id, b.item && b.item.id, b.data && b.data.id, b.cart_item && b.cart_item.id, b.cartItem && b.cartItem.id];
  for (const v of c) if (v !== undefined && v !== null) return v;
  return null;
}

function addItem(token, articleId, name) {
  return http.post(
    `${BASE_URL}/api/cart/items`,
    JSON.stringify({ article_id: articleId, quantity: 1 }),
    { headers: jsonHeaders(token), tags: { name } }
  );
}

// Vérifie les hypothèses AVANT la montée en charge (connexion Firebase, sync, forme des réponses)
export function setup() {
  if (!API_KEY || USERS.length === 0) {
    throw new Error("WEB_API_KEY et TEST_USERS sont requis (voir l'en-tête du fichier).");
  }
  const tokens = [];
  for (const u of USERS) {
    const r = http.post(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`,
      JSON.stringify({ email: u.email, password: u.password, returnSecureToken: true }),
      { headers: { "Content-Type": "application/json" } }
    );
    if (r.status !== 200) throw new Error(`Connexion Firebase refusée pour ${u.email} (HTTP ${r.status}) : ${r.body}`);
    const token = parse(r).idToken;
    const sync = http.post(`${BASE_URL}/api/users/sync`, null, { headers: jsonHeaders(token) });
    if (sync.status >= 400) throw new Error(`/api/users/sync a échoué pour ${u.email} (HTTP ${sync.status}) : ${sync.body}`);
    tokens.push(token);
  }

  const a = parse(http.get(`${BASE_URL}/api/articles`));
  const list = Array.isArray(a) ? a : (a && (a.articles || a.data)) || [];
  const articleIds = list.slice(0, 20).map((x) => x.id).filter((x) => x !== undefined);
  if (articleIds.length === 0) throw new Error("Aucun article trouvé via GET /api/articles : le panier ne peut pas être testé.");

  // Sonde : ajout puis suppression d'une ligne de panier, pour vérifier la forme de la réponse
  const probe = addItem(tokens[0], articleIds[0], "probe add");
  if (probe.status < 200 || probe.status >= 300) throw new Error(`POST /api/cart/items a échoué (HTTP ${probe.status}) : ${probe.body}`);
  const lineId = extractId(probe);
  if (lineId === null) throw new Error(`Impossible de lire l'id de la ligne de panier dans la réponse : ${probe.body}`);
  http.del(`${BASE_URL}/api/cart/items/${lineId}`, null, { headers: jsonHeaders(tokens[0]) });

  return { tokens, articleIds };
}

function cartCycle(token, articleId) {
  const add = addItem(token, articleId, "POST /api/cart/items");
  const ok = check(add, { "add 2xx": (x) => x.status >= 200 && x.status < 300 });
  writeErrors.add(!ok);
  errors.add(!ok);
  if (!ok) return null;
  const id = extractId(add);
  if (id === null) return null;
  const upd = http.put(`${BASE_URL}/api/cart/items/${id}`, JSON.stringify({ quantity: 2 }), {
    headers: jsonHeaders(token),
    tags: { name: "PUT /api/cart/items/:id" },
  });
  const okU = check(upd, { "update 2xx": (x) => x.status >= 200 && x.status < 300 });
  writeErrors.add(!okU);
  errors.add(!okU);
  return id;
}

export default function (data) {
  const token = data.tokens[Math.floor(Math.random() * data.tokens.length)];
  const articleId = data.articleIds[Math.floor(Math.random() * data.articleIds.length)];
  const headers = { headers: jsonHeaders(token) };
  const r = Math.random();

  if (WITH_ORDERS && r < 0.02) {
    // Commande : transforme le panier actif en commande
    cartCycle(token, articleId);
    const o = http.post(`${BASE_URL}/api/orders`, JSON.stringify({ shipping_address: "LOADTEST" }), {
      headers: jsonHeaders(token),
      tags: { name: "POST /api/orders" },
    });
    const ok = check(o, { "order 2xx": (x) => x.status >= 200 && x.status < 300 });
    writeErrors.add(!ok);
    errors.add(!ok);
  } else if (r < 0.17) {
    // Cycle d'écriture : ajout -> modification -> suppression
    const id = cartCycle(token, articleId);
    if (id !== null) http.del(`${BASE_URL}/api/cart/items/${id}`, null, { headers: jsonHeaders(token), tags: { name: "DELETE /api/cart/items/:id" } });
  } else {
    let path;
    if (r < 0.47) path = "/api/cart";
    else if (r < 0.62) path = "/api/users/me";
    else if (r < 0.77) path = "/api/orders";
    else path = "/api/articles"; // navigation catalogue (publique)
    const res = http.get(`${BASE_URL}${path}`, Object.assign({ tags: { name: `GET ${path}` } }, headers));
    errors.add(!check(res, { "status 200": (x) => x.status === 200 }));
  }
}
