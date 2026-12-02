// tests unitaires du middleware aRole (protection des routes selon le role)
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { aRole } = require("../src/middleware/auth");

// faux objet res qui garde le code et la reponse
function fauxRes() {
  return {
    code: null,
    donnees: null,
    status(c) { this.code = c; return this; },
    json(d) { this.donnees = d; return this; }
  };
}

describe("aRole", () => {
  test("refuse avec 401 si personne est connecte", () => {
    const res = fauxRes();
    let suivant = false;

    aRole("client")({ session: {} }, res, () => { suivant = true; });

    assert.equal(res.code, 401);
    assert.equal(suivant, false);
  });

  test("refuse avec 403 si le role est pas le bon", () => {
    const res = fauxRes();
    let suivant = false;

    aRole("admin")({ session: { utilisateur: { id: 1, role: "client" } } }, res, () => { suivant = true; });

    assert.equal(res.code, 403);
    assert.deepEqual(res.donnees, { erreur: "Acces refuse." });
    assert.equal(suivant, false);
  });

  test("laisse passer si le role est le bon", () => {
    const res = fauxRes();
    let suivant = false;

    aRole("barbier")({ session: { utilisateur: { id: 1, role: "barbier" } } }, res, () => { suivant = true; });

    assert.equal(suivant, true);
    assert.equal(res.code, null);
  });
});
