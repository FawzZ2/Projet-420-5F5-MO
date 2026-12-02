// tests unitaires des routes du client : acces et reservation (avec une fausse bd)
const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { fausseBd, fausseConnexion, demarrer, arreter, nouveauClient, connecter } = require("./aide");

let client;
before(demarrer);
after(arreter);
beforeEach(async () => {
  fausseBd.vider();
  client = await connecter("client", 4);
});

describe("acces", () => {
  test("refuse si personne est connecte", async () => {
    const res = await nouveauClient()("POST", "/api/client/reserver", { disponibilite_id: 1, service_id: 1 });
    assert.equal(res.status, 401);
  });

  test("refuse un barbier qui essaie de reserver", async () => {
    const barbier = await connecter("barbier", 2);

    const res = await barbier("POST", "/api/client/reserver", { disponibilite_id: 1, service_id: 1 });

    assert.equal(res.status, 403);
  });
});

describe("POST /api/client/reserver", () => {
  test("refuse s'il manque le creneau ou le service", async () => {
    const res = await client("POST", "/api/client/reserver", { service_id: 1 });

    assert.equal(res.status, 400);
    assert.equal(fausseBd.nbConnexions, 0);
  });

  test("refuse un creneau passe ou trop court pour le service", async () => {
    fausseBd.connexion = fausseConnexion([[[]]]); // le SELECT ... FOR UPDATE trouve rien

    const res = await client("POST", "/api/client/reserver", { disponibilite_id: 9, service_id: 3 });

    assert.equal(res.status, 400);
    assert.equal(fausseBd.connexion.etat.rollback, true);
    assert.equal(fausseBd.connexion.etat.commit, false);
  });

  test("refuse un creneau deja reserve (409) sans rien ajouter", async () => {
    fausseBd.connexion = fausseConnexion([[[{ id: 1, barbier_id: 2, est_reserve: 1 }]]]);

    const res = await client("POST", "/api/client/reserver", { disponibilite_id: 1, service_id: 1 });

    assert.equal(res.status, 409);
    assert.equal(fausseBd.connexion.appels.length, 1); // pas d'INSERT
    assert.equal(fausseBd.connexion.etat.rollback, true);
  });

  test("la plage est bloquee avec FOR UPDATE dans une transaction", async () => {
    fausseBd.connexion = fausseConnexion([[[{ id: 1, barbier_id: 2, est_reserve: 0 }]], [{}], [{}]]);

    await client("POST", "/api/client/reserver", { disponibilite_id: 1, service_id: 1 });

    assert.equal(fausseBd.connexion.etat.transaction, true);
    assert.ok(fausseBd.connexion.appels[0].sql.includes("FOR UPDATE"));
  });

  test("reserve : ajoute le rendez-vous avec l'id de la session et marque la plage", async () => {
    fausseBd.connexion = fausseConnexion([[[{ id: 1, barbier_id: 2, est_reserve: 0 }]], [{}], [{}]]);

    const res = await client("POST", "/api/client/reserver", { disponibilite_id: 1, service_id: 1 });

    assert.equal(res.status, 200);
    const insert = fausseBd.connexion.appels[1];
    assert.ok(insert.sql.includes("INSERT INTO rendezvous"));
    assert.deepEqual(insert.params, [4, 2, 1, 1]); // client 4 (session), barbier 2, service 1, plage 1
    assert.ok(fausseBd.connexion.appels[2].sql.includes("est_reserve = 1"));
    assert.equal(fausseBd.connexion.etat.commit, true);
    assert.equal(fausseBd.connexion.etat.release, true);
  });
});
