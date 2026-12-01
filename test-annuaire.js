const fs = require("fs");
const vm = require("vm");
const assert = require("assert");
const { webcrypto } = require("crypto");

let passes = 0, echecs = 0;
function test(nom, fn) {
  try { fn(); passes++; console.log("PASS  " + nom); }
  catch (e) { echecs++; process.exitCode = 1; console.error("ECHEC " + nom + "\n      " + String(e.message || e)); }
}
async function testA(nom, fn) {
  try { await fn(); passes++; console.log("PASS  " + nom); }
  catch (e) { echecs++; process.exitCode = 1; console.error("ECHEC " + nom + "\n      " + String(e.message || e)); }
}

const html = fs.readFileSync(require("path").join(__dirname, "annuaire.html"), "utf8");
const lines = html.split("\n");
const src = lines.slice(356, 3071).join("\n");

function stubEl() {
  return {
    style: {}, textContent: "", value: "", innerHTML: "", hidden: false, disabled: false,
    setAttribute() {}, getAttribute() { return null; }, appendChild() {}, removeChild() {},
    addEventListener() {}, removeEventListener() {}, querySelector() { return stubEl(); },
    querySelectorAll() { return []; }, classList: { add() {}, remove() {}, toggle() {} },
    focus() {}, click() {}, remove() {},
  };
}
function makeSandbox(withCrypto) {
  const sandbox = {
    console, setTimeout, clearTimeout, TextEncoder, TextDecoder,
    Uint8Array, Array, Object, JSON, Math, Date, RegExp, Promise, Map, Set, WeakMap,
    String, Number, Boolean, Error, TypeError, Symbol,
    crypto: withCrypto ? webcrypto : undefined,
    document: {
      getElementById: (id) => (id === "annuaire-data" ? null : stubEl()),
      querySelector: () => stubEl(), querySelectorAll: () => [],
      addEventListener: () => {},
      createElement: () => stubEl(),
    },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: {}, location: { href: "file:///test.html", reload() {} },
  };
  sandbox.window = {
    crypto: withCrypto ? webcrypto : undefined,
    addEventListener() {}, removeEventListener() {},
    location: sandbox.location, navigator: sandbox.navigator,
    setTimeout, clearTimeout,
  };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return sandbox;
}

const S = makeSandbox(true);
const run = (code) => vm.runInContext(code, S);
const egalJson = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));

test("norm : casse, accents, espaces multiples, trim", () => {
  assert.strictEqual(S.norm("  Dûpont   JEAN "), "dupont jean");
  assert.strictEqual(S.norm("Éléonore  Martin"), "eleonore martin");
  assert.strictEqual(S.norm(null), "");
  assert.strictEqual(S.norm("A\tB\nC"), "a b c");
});

test("uid : aleatoire crypto, format alphanumérique, unicité", () => {
  const ids = new Set();
  for (let i = 0; i < 2000; i++) {
    const u = S.uid();
    assert.ok(/^[a-z0-9]+$/.test(u), "format: " + u);
    ids.add(u);
  }
  assert.strictEqual(ids.size, 2000);
});

test("parseCsv : BOM, guillemets, saut de ligne embarqué, CRLF, ; , tab, lignes vides", () => {
  const eq = (a, b) => egalJson(a, b);
  eq(S.parseCsv("A;B\n1;2"), [["A", "B"], ["1", "2"]]);
  eq(S.parseCsv("﻿A;B\r\n1;2\r\n"), [["A", "B"], ["1", "2"]]);
  eq(S.parseCsv('"a;b";"x""y"\n"l1\nl2";z'), [["a;b", 'x"y'], ["l1\nl2", "z"]]);
  eq(S.parseCsv("A,B\n1,2"), [["A", "B"], ["1", "2"]]);
  eq(S.parseCsv("A\tB\n1\t2"), [["A", "B"], ["1", "2"]]);
  eq(S.parseCsv("A;B\n\n1;2\n\n"), [["A", "B"], ["1", "2"]]);
});

test("csvSur : garde anti-formules (=, @, +- non numérique), numéros conservés", () => {
  assert.strictEqual(S.csvSur("=HYPERLINK(\"http://x\")"), "'=HYPERLINK(\"http://x\")");
  assert.strictEqual(S.csvSur("@cmd"), "'@cmd");
  assert.strictEqual(S.csvSur("-texte"), "'-texte");
  assert.strictEqual(S.csvSur("+33601020304"), "+33601020304");
  assert.strictEqual(S.csvSur("-5"), "-5");
  assert.strictEqual(S.csvSur("plain"), "plain");
});

test("csvCell : echappement guillemets/séparateur/saut de ligne", () => {
  assert.strictEqual(S.csvCell("a;b", ";"), '"a;b"');
  assert.strictEqual(S.csvCell('x"y', ";"), '"x""y"');
  assert.strictEqual(S.csvCell("l1\nl2", ";"), '"l1\nl2"');
  assert.strictEqual(S.csvCell("plain", ";"), "plain");
});

test("buildCsv : BOM + CRLF + en-tête + garde formules, aller-retour via parseCsv", () => {
  run("state={title:'T',subtitle:'',sep:';',columns:[{id:'c1',name:'NOM',type:'texte'},{id:'c2',name:'ADRESSE E-MAIL',type:'email'}],rows:[{id:'r1',data:{c1:'DUPONT; Martin',c2:'=cmd'}}],historique:[],docId:'t'}");
  const csv = S.buildCsv(";", false);
  assert.strictEqual(csv.charCodeAt(0), 0xFEFF);
  const back = S.parseCsv(csv);
  egalJson(back[0], ["NOM", "ADRESSE E-MAIL"]);
  assert.strictEqual(back[1][0], "DUPONT; Martin");
  assert.strictEqual(back[1][1], "'=cmd");
});

test("cleFiche : priorité mail > tel > nom, normalisations", () => {
  run("state={columns:[{id:'n',name:'Prénom et NOM',type:'texte'},{id:'t',name:'NUMÉRO DE TÉLÉPHONE',type:'tel'},{id:'e',name:'ADRESSE E-MAIL',type:'email'}],rows:[],historique:[]}");
  assert.strictEqual(S.cleFiche({ e: "A@B.FR", t: "0601", n: "X" }), "mail:a@b.fr");
  assert.strictEqual(S.cleFiche({ e: "", t: "+33 6 01 02 03 04", n: "X" }), "tel:0601020304");
  assert.strictEqual(S.cleFiche({ n: "  Dûpont   JEAN " }), "nom:dupont jean");
  assert.strictEqual(S.cleFiche({}), "");
});

test("importGridDedup 'ignorer' : doublon e-mail ignoré, rapport, conflit signalé", () => {
  run("save=function(){}; render=function(){}; sort={col:null};");
  run("state={columns:[{id:'n',name:'Prénom et NOM',type:'texte'},{id:'e',name:'ADRESSE E-MAIL',type:'email'}],rows:[{id:'r0',data:{n:'DUPONT Jean',e:'a@b.fr'}}],historique:[]}");
  const grid = S.parseCsv("Prénom et NOM;ADRESSE E-MAIL\nNouveau Nom;A@B.FR\nMARTIN Marie;m@m.fr");
  const r = S.importGridDedup(grid, "ignorer");
  assert.strictEqual(r.nb, 1);
  assert.strictEqual(r.rapport.ignores, 1);
  egalJson(r.rapport.conflits, ["mail:a@b.fr"]);
  assert.strictEqual(run("state.rows.length"), 2);
  assert.strictEqual(run("state.rows[1].data.n"), "MARTIN Marie");
});

test("importGridDedup 'ecraser' : la fiche existante est mise à jour", () => {
  run("state={columns:[{id:'n',name:'Prénom et NOM',type:'texte'},{id:'e',name:'ADRESSE E-MAIL',type:'email'}],rows:[{id:'r0',data:{n:'ANCIEN',e:'a@b.fr'}}],historique:[]}");
  const grid = S.parseCsv("Prénom et NOM;ADRESSE E-MAIL\nNOUVEAU;A@B.fr");
  const r = S.importGridDedup(grid, "ecraser");
  assert.strictEqual(r.nb, 0);
  assert.strictEqual(r.rapport.ecrases, 1);
  assert.strictEqual(run("state.rows.length"), 1);
  assert.strictEqual(run("state.rows[0].data.n"), "NOUVEAU");
});

test("doublon interne au CSV géré ; colonne inconnue créée", () => {
  run("state={columns:[{id:'e',name:'ADRESSE E-MAIL',type:'email'}],rows:[],historique:[]}");
  const grid = S.parseCsv("ADRESSE E-MAIL;BATIMENT\nd@d.fr;HQ\nD@D.FR;Annexe");
  const r = S.importGridDedup(grid, "ignorer");
  assert.strictEqual(r.nb, 1);
  assert.strictEqual(r.rapport.ignores, 1);
  assert.strictEqual(run("state.columns.length"), 2);
  assert.strictEqual(run("state.columns[1].name"), "BATIMENT");
  assert.strictEqual(run("state.rows[0].data[state.columns[1].id]"), "HQ");
});

test("delaiEchec : croissant, plafonné à 5 s", () => {
  run("echecsMdp=0"); assert.strictEqual(S.delaiEchec(), 0);
  run("echecsMdp=3"); assert.strictEqual(S.delaiEchec(), 1200);
  run("echecsMdp=20"); assert.strictEqual(S.delaiEchec(), 5000);
});

(async () => {
  await testA("hashPwd fort (PBKDF2 310k) : préfixe p1, déterministe, itérations prises en compte", async () => {
    const salt = "00112233445566778899aabbccddeeff";
    const h1 = await S.hashPwd("secret", salt, S.ITER_MDP);
    const h2 = await S.hashPwd("secret", salt, S.ITER_MDP);
    const hLegacy = await S.hashPwd("secret", salt);
    assert.ok(h1.startsWith("p1:"));
    assert.strictEqual(h1, h2);
    assert.notStrictEqual(h1, hLegacy);
    assert.strictEqual(S.ITER_MDP, 310000);
    assert.strictEqual(S.ITER_MDP_LEGACY, 120000);
  });
  await testA("hashPwd repli faible (sans crypto.subtle) : préfixe f1", async () => {
    const S2 = makeSandbox(false);
    const h = await S2.hashPwd("secret", "00112233445566778899aabbccddeeff");
    assert.ok(h.startsWith("f1:"));
    assert.strictEqual(S2.cryptoFort(), false);
  });
  await testA("compatibilité : une empreinte p1 legacy (120k) se vérifie avec iter absent", async () => {
    const salt = "00112233445566778899aabbccddeeff";
    const legacy = await S.hashPwd("secret", salt, 120000);
    const viaDefaut = await S.hashPwd("secret", salt);
    assert.strictEqual(legacy, viaDefaut);
  });
  console.log("\nRésultat : " + passes + " tests réussis, " + echecs + " échec(s)");
  if (echecs) process.exit(1);
})();
