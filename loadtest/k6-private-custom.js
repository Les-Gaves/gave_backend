// Test de charge k6 - routes PRIVEES de gave_backend (authentification Firebase)
//
// Les erreurs "métier" attendues ne sont PAS comptées comme des erreurs :
//   409 (stock insuffisant) sur ajout / modification de panier
//   404 (ligne de panier introuvable) sur modification / suppression
//   400 / 409 sur la création de commande (panier vide ou stock)
// Elles sont comptées à part (expected_409_stock, expected_404_notfound, expected_400_other).
// Toute autre réponse (5xx, 401, 403, 404 sur une lecture...) reste une vraie erreur.
//
// Prérequis : 3 à 10 comptes de test créés dans Firebase (Authentication > Users > Add user).
//
// Lancement (Cloud Shell) :
//   docker run --rm -i \
//     -e BASE_URL=https://gave-backend-190425491239.europe-west9.run.app \
//     -e WEB_API_KEY=VOTRE_CLE_WEB_FIREBASE \
//     -e TEST_USERS="test1@test.fr:123456,test2@test.fr:123456" \
//     -e PEAK=300 \
//     grafana/k6 run - < k6-private.js 2>&1 | tee resultat-k6.txt
//
// Options : WITH_ORDERS=1 ajoute de rares créations de commandes (shipping_address = "LOADTEST").
// PEAK = itérations/s au pic (une itération = 1 à 3 requêtes).
// Ne mettez ni virgule ni espace dans les mots de passe de test.

import http from "k6/http";
import { check } from "k6";
import { Rate, Counter } from "k6/metrics";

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

const errors = new Rate("errors");               // vraies erreurs uniquement
const writeErrors = new Rate("write_errors");    // vraies erreurs d'écriture uniquement
const expected409 = new Counter("expected_409_stock");
const expected404 = new Counter("expected_404_notfound");
const expectedOther = new Counter("expected_400_other");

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
    errors: ["rate<0.01"],
    write_errors: ["rate<0.02"],
    http_req_failed: ["rate<0.02"],      // les statuts attendus ne comptent pas (voir responseCallback)
    http_req_duration: ["p(95)<1500"],
  },
};

function jsonHeaders(token) {
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

// Paramètres d'écriture : les statuts "expected" ne sont pas comptés dans http_req_failed
function wparams(token, name, expected) {
  return {
    headers: jsonHeaders(token),
    tags: { name },
    responseCallback: http.expectedStatuses({ min: 200, max: 299 }, ...expected),
  };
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

// Classe une réponse d'écriture : "ok", "expected" (erreur métier normale) ou "error" (vraie erreur)
function record(res, expected) {
  if (res.status >= 200 && res.status < 300) {
    writeErrors.add(false);
    errors.add(false);
    return "ok";
  }
  if (expected.indexOf(res.status) !== -1) {
    if (res.status === 409) expected409.add(1);
    else if (res.status === 404) expected404.add(1);
    else expectedOther.add(1);
    writeErrors.add(false);
    errors.add(false);
    return "expected";
  }
  writeErrors.add(true);
  errors.add(true);
  if (Math.random() < 0.05) {
    console.warn(`${res.request.method} ${res.request.url} -> ${res.status}: ${String(res.body).slice(0, 150)}`);
  }
  return "error";
}

function addItem(token, articleId, name, expected) {
  return http.post(
    `${BASE_URL}/api/cart/items`,
    JSON.stringify({ article_id: articleId, quantity: 1 }),
    wparams(token, name, expected)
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
  const probe = addItem(tokens[0], articleIds[0], "probe add", []);
  if (probe.status < 200 || probe.status >= 300) throw new Error(`POST /api/cart/items a échoué (HTTP ${probe.status}) : ${probe.body}`);
  const lineId = extractId(probe);
  if (lineId === null) throw new Error(`Impossible de lire l'id de la ligne de panier dans la réponse : ${probe.body}`);
  http.del(`${BASE_URL}/api/cart/items/${lineId}`, null, { headers: jsonHeaders(tokens[0]) });

  return { tokens, articleIds };
}

// Ajout puis modification. Retourne l'id de la ligne si elle existe encore, sinon null.
function cartCycle(token, articleId) {
  const add = addItem(token, articleId, "POST /api/cart/items", [409]);
  if (record(add, [409]) !== "ok") return null;
  const id = extractId(add);
  if (id === null) {
    errors.add(true);
    writeErrors.add(true);
    return null;
  }
  const upd = http.put(
    `${BASE_URL}/api/cart/items/${id}`,
    JSON.stringify({ quantity: 2 }),
    wparams(token, "PUT /api/cart/items/:id", [404, 409])
  );
  return record(upd, [404, 409]) === "error" ? null : id;
}

export default function (data) {
  // Chaque VU garde la même paire (compte, article) : pas de collisions entre VUs
  // tant que le nombre de VUs <= nb_comptes x nb_articles.
  const n = data.tokens.length;
  const m = data.articleIds.length;
  const slot = (__VU - 1) % (n * m);
  const token = data.tokens[slot % n];
  const articleId = data.articleIds[Math.floor(slot / n) % m];
  const r = Math.random();

  if (WITH_ORDERS && r < 0.02) {
    // Commande : transforme le panier actif en commande
    cartCycle(token, articleId);
    const o = http.post(
      `${BASE_URL}/api/orders`,
      JSON.stringify({ shipping_address: "LOADTEST" }),
      wparams(token, "POST /api/orders", [400, 409])
    );
    record(o, [400, 409]);
  } else if (r < 0.17) {
    // Cycle d'écriture : ajout -> modification -> suppression
    const id = cartCycle(token, articleId);
    if (id !== null) {
      const del = http.del(`${BASE_URL}/api/cart/items/${id}`, null, wparams(token, "DELETE /api/cart/items/:id", [404]));
      record(del, [404]);
    }
  } else {
    let path;
    if (r < 0.47) path = "/api/cart";
    else if (r < 0.62) path = "/api/users/me";
    else if (r < 0.77) path = "/api/orders";
    else path = "/api/articles"; // navigation catalogue (publique)
    const res = http.get(`${BASE_URL}${path}`, { headers: jsonHeaders(token), tags: { name: `GET ${path}` } });
    errors.add(!check(res, { "status 200": (x) => x.status === 200 }));
  }
}
