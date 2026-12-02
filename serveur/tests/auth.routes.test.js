// tests unitaires des routes d'inscription et de connexion (avec une fausse bd)
const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { fausseBd, hashTest, demarrer, arreter, nouveauClient } = require("./aide");

before(demarrer);
after(arreter);
beforeEach(() => fausseBd.vider());

describe("POST /api/inscription", () => {
  test("refuse si un champ est vide", async () => {
    const res = await nouveauClient()("POST", "/api/inscription", { nom: "", courriel: "a@a.ca", password: "Test1234" });

    assert.equal(res.status, 400);
    assert.equal(res.body.erreur, "Tous les champs sont obligatoires.");
    assert.equal(fausseBd.appels.length, 0);
  });

  test("refuse un mot de passe de moins de 8 caracteres", async () => {
    const res = await nouveauClient()("POST", "/api/inscription", { nom: "Bob", courriel: "b@b.ca", password: "abc" });

    assert.equal(res.status, 400);
    assert.equal(fausseBd.appels.length, 0);
  });

  test("refuse un courriel deja utilise", async () => {
    fausseBd.reponses.push([[{ id: 4 }]]); // le SELECT trouve deja quelqu'un

    const res = await nouveauClient()("POST", "/api/inscription", { nom: "Bob", courriel: "client@test.ca", password: "Test1234" });

    assert.equal(res.status, 400);
    assert.equal(res.body.erreur, "Ce courriel est deja utilise.");
    assert.equal(fausseBd.appels.length, 1); // pas d'INSERT
  });

  test("cree toujours un client, meme si on envoie role admin", async () => {
    fausseBd.reponses.push([[]], [{ insertId: 12 }]); // courriel libre, puis INSERT

    const res = await nouveauClient()("POST", "/api/inscription", { nom: "Bob", courriel: "bob@test.ca", password: "Test1234", role: "admin" });

    assert.equal(res.status, 200);
    assert.equal(res.body.role, "client");
    const insert = fausseBd.appels[1];
    assert.ok(insert.sql.includes("'client'"));
    assert.ok(!insert.params.includes("admin"));
  });

  test("le mot de passe est chiffre avant d'aller dans la bd", async () => {
    fausseBd.reponses.push([[]], [{ insertId: 12 }]);

    await nouveauClient()("POST", "/api/inscription", { nom: "Bob", courriel: "bob@test.ca", password: "Test1234" });

    const motDePasseEnBd = fausseBd.appels[1].params[2];
    assert.notEqual(motDePasseEnBd, "Test1234");
    assert.ok(motDePasseEnBd.startsWith("$2b$"));
  });
});

describe("POST /api/connexion", () => {
  test("refuse un mauvais mot de passe", async () => {
    fausseBd.reponses.push([[{ id: 4, nom: "Alex", password: hashTest, role: "client", actif: 1 }]]);

    const res = await nouveauClient()("POST", "/api/connexion", { courriel: "client@test.ca", password: "mauvais123" });

    assert.equal(res.status, 401);
    assert.equal(res.body.erreur, "Courriel ou mot de passe invalide.");
  });

  test("donne le meme message si le courriel existe pas", async () => {
    fausseBd.reponses.push([[]]);

    const res = await nouveauClient()("POST", "/api/connexion", { courriel: "inconnu@test.ca", password: "Test1234" });

    assert.equal(res.status, 401);
    assert.equal(res.body.erreur, "Courriel ou mot de passe invalide.");
  });

  test("refuse un compte retire (actif = 0)", async () => {
    fausseBd.reponses.push([[{ id: 3, nom: "Sofiane", password: hashTest, role: "barbier", actif: 0 }]]);

    const res = await nouveauClient()("POST", "/api/connexion", { courriel: "sofiane@barberbook.ca", password: "Test1234" });

    assert.equal(res.status, 401);
  });

  test("connecte et retourne le role", async () => {
    fausseBd.reponses.push([[{ id: 2, nom: "Marc", password: hashTest, role: "barbier", actif: 1 }]]);

    const res = await nouveauClient()("POST", "/api/connexion", { courriel: "marc@barberbook.ca", password: "Test1234" });

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { nom: "Marc", role: "barbier" });
  });
});

describe("session", () => {
  test("/api/moi refuse si personne est connecte", async () => {
    const res = await nouveauClient()("GET", "/api/moi");
    assert.equal(res.status, 401);
  });

  test("apres la deconnexion, on est plus connecte", async () => {
    const envoyer = nouveauClient();
    fausseBd.reponses.push([[{ id: 4, nom: "Alex", password: hashTest, role: "client", actif: 1 }]]);
    await envoyer("POST", "/api/connexion", { courriel: "client@test.ca", password: "Test1234" });

    assert.equal((await envoyer("GET", "/api/moi")).status, 200);
    await envoyer("POST", "/api/deconnexion");
    assert.equal((await envoyer("GET", "/api/moi")).status, 401);
  });
});
