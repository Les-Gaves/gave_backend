-- =====================================================================
-- Données d'exemple : boutique GAVE (matériel d'eaux vives)
-- =====================================================================

BEGIN;

-- Garde-fou : ne jamais dupliquer le catalogue
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM articles) THEN
    RAISE EXCEPTION 'La table articles n''est pas vide : script prévu pour un catalogue vide (voir la section "Remise à zéro" en bas du fichier)';
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 1. Catégories
-- ---------------------------------------------------------------------
INSERT INTO categories (name) VALUES
  ('Kayak'),
  ('Rafting'),
  ('Canoë'),
  ('Sécurité');

-- ---------------------------------------------------------------------
-- 2. Articles 
-- ---------------------------------------------------------------------
INSERT INTO articles (name, category_id, description, image_path, price, stock)
SELECT v.name, c.id, v.description, v.image_path, v.price, v.stock
FROM (VALUES
  ('Pyranha Scorch Creek M', 'Kayak',
   'Kayak de creek conçu pour garder sa vitesse sur les chutes et traverser les rouleaux puissants. Rocker agressif et excellente stabilité secondaire. 267 cm, 303 L, pagayeur de 65 à 95 kg.',
   'articles/pyranha-scorch-creek-m.jpg', 1390.00, 5),
  ('Jackson Kayak Rockstar V', 'Kayak',
   'Kayak freestyle taillé pour les loops, cartwheels et figures dans la vague du gave. Siège ergonomique très confortable. 178 cm, 225 L, 13,5 kg.',
   'articles/jackson-rockstar-v.jpg', 1280.00, 4),
  ('Pagaie Carbone Werner Player R30', 'Kayak',
   'Pagaie carbone aux pales asymétriques pour une relance nerveuse sans fatigue articulaire. Manche courbé de 197 cm, angle de croisement réglable, 785 g.',
   'articles/werner-player-r30.jpg', 415.00, 6),
  ('Gumotex Pulsar 380 Pro', 'Rafting',
   'Raft autovideur pour équipages de 6 à 7 personnes. Tissu Nitrilon renforcé résistant aux chocs sur rochers. 380 x 178 cm, 44 kg.',
   'articles/gumotex-pulsar-380-pro.jpg', 2790.00, 2),
  ('Pack Pagaies Raft TNP Pro (lot de 6)', 'Rafting',
   'Lot de 6 pagaies simples de rafting très robustes : manche aluminium de 30 mm, pale en polyéthylène injecté, poignée en T. 150 cm, jaune et noir haute visibilité.',
   'articles/pack-pagaies-raft-tnp.jpg', 289.00, 15),
  ('Old Town Discovery 158', 'Canoë',
   'Canoë canadien de référence pour balades et bivouacs en rivière, en polyéthylène trois couches indestructible. 480 cm, charge de 476 kg, 39 kg.',
   'articles/old-town-discovery-158.jpg', 1190.00, 3),
  ('Sevylor Ottawa Gonflable 2+1', 'Canoë',
   'Canoë gonflable pour deux adultes et un enfant, avec dérive amovible pour une bonne tenue de cap. 383 x 92 cm, 20 kg, charge maximale 225 kg.',
   'articles/sevylor-ottawa.jpg', 649.00, 8),
  ('Gilet Sauveteur HF Serpent 70N', 'Sécurité',
   'Gilet d''aide à la flottabilité pour kayakistes et guides de rafting : largueur de sécurité, sangle de poitrine, poches VHF et mousqueton. 70 N, norme ISO 12402.',
   'articles/gilet-hf-serpent-70n.jpg', 195.00, 25),
  ('Casque Eaux Vives WRSI Current Pro', 'Sécurité',
   'Casque eaux vives à coque multicouche, sous-calotte EVA et protège-oreilles amovibles. Homologué CE EN 1385, ajustement occipital.',
   'articles/casque-wrsi-current-pro.jpg', 145.00, 18),
  ('Corde de Sécurité Palm Pro Throwline 20 m', 'Sécurité',
   'Sac de sauvetage à lancer avec 20 m de corde flottante haute visibilité de 11 mm, résistance à la rupture de 10 kN, point d''attache ceinture.',
   'articles/corde-palm-throwline-20m.jpg', 85.00, 30),
  ('Combinaison Étanche Kokatat Hydrus 3L', 'Sécurité',
   'Combinaison sèche intégrale trois couches respirante, manchons latex et chaussettes intégrées. Pour pagayer au chaud dans les eaux de fonte pyrénéennes.',
   'articles/combinaison-kokatat-hydrus.jpg', 899.00, 0),
  ('Sac Étanche Ortlieb Duffle RS 85 L', 'Sécurité',
   'Grand sac d''expédition étanche IP67 avec bretelles amovibles et roulettes pour transporter tout l''équipement jusqu''au camp de base. 85 litres.',
   'articles/sac-ortlieb-duffle-rs-85l.jpg', 219.00, 12)
) AS v(name, category, description, image_path, price, stock)
JOIN categories c ON c.name = v.category;

-- ---------------------------------------------------------------------
-- 3. Utilisateurs fictifs 
-- ---------------------------------------------------------------------
INSERT INTO users (id, first_name, last_name, phone, email, role) VALUES
  ('seed-user-001', 'Camille', 'Dupuy',  '0600000001', 'camille.dupuy@example.com', 'user'),
  ('seed-user-002', 'Lucas',   'Martin', '0600000002', 'lucas.martin@example.com',  'user')
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------
-- 4. Paniers, lignes de panier et commandes
-- ---------------------------------------------------------------------
DO $$
DECLARE
  camille text := 'seed-user-001';
  lucas   text := 'seed-user-002';
  c_cam_1 int; c_cam_2 int; c_cam_actif int;
  c_luc_1 int; c_luc_2 int; c_luc_3 int; c_luc_actif int;
BEGIN
  INSERT INTO carts (user_id) VALUES (camille) RETURNING id INTO c_cam_1;
  INSERT INTO carts (user_id) VALUES (camille) RETURNING id INTO c_cam_2;
  INSERT INTO carts (user_id) VALUES (camille) RETURNING id INTO c_cam_actif;
  INSERT INTO carts (user_id) VALUES (lucas)   RETURNING id INTO c_luc_1;
  INSERT INTO carts (user_id) VALUES (lucas)   RETURNING id INTO c_luc_2;
  INSERT INTO carts (user_id) VALUES (lucas)   RETURNING id INTO c_luc_3;
  INSERT INTO carts (user_id) VALUES (lucas)   RETURNING id INTO c_luc_actif; -- panier actif vide

  INSERT INTO cart_items (cart_id, article_id, quantity)
  SELECT v.cart_id, a.id, v.qty
  FROM (VALUES
    (c_cam_1,     'Pyranha Scorch Creek M',                      1),
    (c_cam_1,     'Gilet Sauveteur HF Serpent 70N',              1),
    (c_cam_1,     'Pagaie Carbone Werner Player R30',            1),
    (c_cam_2,     'Pack Pagaies Raft TNP Pro (lot de 6)',        1),
    (c_cam_2,     'Corde de Sécurité Palm Pro Throwline 20 m',   2),
    (c_cam_actif, 'Casque Eaux Vives WRSI Current Pro',          1),
    (c_cam_actif, 'Sac Étanche Ortlieb Duffle RS 85 L',          1),
    (c_luc_1,     'Gumotex Pulsar 380 Pro',                      1),
    (c_luc_2,     'Old Town Discovery 158',                      1),
    (c_luc_2,     'Gilet Sauveteur HF Serpent 70N',              2),
    (c_luc_3,     'Sevylor Ottawa Gonflable 2+1',                1)
  ) AS v(cart_id, article_name, qty)
  JOIN articles a ON a.name = v.article_name;

  INSERT INTO orders (user_id, cart_id, status, total_amount, shipping_address, ordered_at, validated_at)
  SELECT v.user_id,
         v.cart_id,
         v.status::order_status,
         (SELECT SUM(a.price * ci.quantity)
            FROM cart_items ci JOIN articles a ON a.id = ci.article_id
           WHERE ci.cart_id = v.cart_id),
         v.address,
         now() - v.age,
         CASE WHEN v.validated THEN now() - v.age + interval '2 hours' END
  FROM (VALUES
    (camille, c_cam_1, 'delivered', '12 rue du Gave, 64000 Pau',            interval '20 days', true),
    (camille, c_cam_2, 'shipped',   '12 rue du Gave, 64000 Pau',            interval '6 days',  true),
    (lucas,   c_luc_1, 'paid',      '8 avenue des Pyrénées, 65100 Lourdes', interval '3 days',  true),
    (lucas,   c_luc_2, 'pending',   '8 avenue des Pyrénées, 65100 Lourdes', interval '1 day',   false),
    (lucas,   c_luc_3, 'cancelled', '8 avenue des Pyrénées, 65100 Lourdes', interval '9 days',  false)
  ) AS v(user_id, cart_id, status, address, age, validated);
END $$;

COMMIT;

-- =====================================================================
-- Remise à zéro (DÉVELOPPEMENT UNIQUEMENT : supprime les données !)
-- Décommenter, lancer, puis relancer le script ci-dessus.
-- Les vrais comptes (table users) ne sont pas touchés.
--
-- TRUNCATE orders, cart_items, carts, articles, categories RESTART IDENTITY CASCADE;
-- DELETE FROM users WHERE id LIKE 'seed-user-%';
-- =====================================================================