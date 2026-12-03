// Attaques contre les règles Firestore de LISTO (firestore.rules), dans l’émulateur. Lancer : npm run test:regles
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc } = require('firebase/firestore');
const APP = 'listo';
const path = require('node:path');
const REGLES = process.env.REGLES_FICHIER || path.join(__dirname, '..', '..', 'firestore.rules');
let env;
const passe = async (p) => { try { await p; return true; } catch { return false; } };
const anonyme = () => env.unauthenticatedContext().firestore();
const qui = (uid, verifie = true) => env.authenticatedContext(uid, { email: uid + '@exemple.fr', email_verified: verifie }).firestore();
const SEM = '2026-11-30';

test.before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-' + APP, firestore: { rules: fs.readFileSync(REGLES, "utf8"), host: '127.0.0.1', port: 8089 } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'admins/yoann'), { ok: true });
    await setDoc(doc(db, `compteur/${SEM}`), APP === 'fluxe' ? { ios: 5, android: 3, autre: 1 } : { ios: 5, android: 3, autre: 1, nouveaux: 2, installes: 4 });
    if (APP === 'fluxe') { await setDoc(doc(db, 'users/alice/s/s1'), { j: '{"poids":80}', mod: 1 }); await setDoc(doc(db, 'clubs/c1'), { n: 'Basic-Fit Test', e: 'basicfit', v: 'Paris', u: 'alice', t: 1 }); }
    else await setDoc(doc(db, 'users/alice/sauvegarde/derniere'), { j: '{"listes":[]}', t: 1, v: 1 });
  });
});
test.after(async () => env && env.cleanup());

const donneesAlice = APP === 'fluxe' ? 'users/alice/s/s1' : 'users/alice/sauvegarde/derniere';
const valeurOk = APP === 'fluxe' ? { j: '{}', mod: 2 } : { j: '{}', t: 2, v: 1 };

test('A. Données privées : ni un anonyme ni Bob ne lisent, modifient ou effacent celles d\'Alice', async () => {
  assert.strictEqual(await passe(getDoc(doc(anonyme(), donneesAlice))), false, 'anonyme lit');
  assert.strictEqual(await passe(getDoc(doc(qui('bob'), donneesAlice))), false, 'Bob lit');
  assert.strictEqual(await passe(setDoc(doc(qui('bob'), donneesAlice), valeurOk)), false, 'Bob écrit');
  assert.strictEqual(await passe(deleteDoc(doc(qui('bob'), donneesAlice))), false, 'Bob efface');
  assert.ok(await passe(getDoc(doc(qui('alice'), donneesAlice))), 'Alice doit lire ses données');
});

test('B. Données privées : pas de champ en plus, pas de document géant', async () => {
  const geant = APP === 'fluxe' ? { j: 'x'.repeat(600000), mod: 3 } : { j: 'x'.repeat(1100000), t: 3, v: 1 };
  assert.strictEqual(await passe(setDoc(doc(qui('alice'), donneesAlice), { ...valeurOk, role: 'admin' })), false, 'champ « role » accepté');
  assert.strictEqual(await passe(setDoc(doc(qui('alice'), donneesAlice), geant)), false, 'document géant accepté');
  assert.ok(await passe(setDoc(doc(qui('alice'), donneesAlice), valeurOk)), 'Alice doit pouvoir sauvegarder');
});

test('C. Compteur : +1 seulement, jamais lu par un utilisateur ordinaire', async () => {
  const base = APP === 'fluxe' ? { ios: 5, android: 3, autre: 1 } : { ios: 5, android: 3, autre: 1, nouveaux: 2, installes: 4 };
  const db = anonyme();
  assert.strictEqual(await passe(setDoc(doc(db, `compteur/${SEM}`), { ...base, ios: 1005 })), false, '+1000 accepté');
  assert.strictEqual(await passe(setDoc(doc(db, `compteur/${SEM}`), { ...base, ios: 0 })), false, 'remise à zéro acceptée');
  assert.strictEqual(await passe(setDoc(doc(db, `compteur/${SEM}`), { ...base, ios: 6, android: 4 })), false, '+2 accepté');
  assert.strictEqual(await passe(setDoc(doc(db, `compteur/${SEM}`), { ...base, ios: 5.5 + 0.5 })), true, 'contrôle : 6 (entier) doit passer'); // 5.5+0.5 = 6
  assert.strictEqual(await passe(setDoc(doc(db, `compteur/${SEM}`), { ...base, ios: 6, pirate: 'x' })), false, 'champ en plus accepté');
  assert.strictEqual(await passe(setDoc(doc(db, 'compteur/pas-une-date'), { ios: 1 })), false, 'nom de semaine libre accepté');
  assert.strictEqual(await passe(getDoc(doc(qui('bob'), `compteur/${SEM}`))), false, 'Bob lit le compteur');
  assert.strictEqual(await passe(deleteDoc(doc(db, `compteur/${SEM}`))), false, 'compteur effacé');
  assert.ok(await passe(getDoc(doc(qui('yoann'), `compteur/${SEM}`))), 'Yoann (admin) doit lire');
});

test('D. Admins : impossible de se déclarer admin ou de lister les admins', async () => {
  assert.strictEqual(await passe(setDoc(doc(qui('bob'), 'admins/bob'), { ok: true })), false, 'Bob s\'est déclaré admin');
  assert.strictEqual(await passe(getDocs(collection(qui('bob'), 'admins'))), false, 'liste des admins lisible');
  assert.strictEqual(await passe(getDoc(doc(qui('bob'), 'admins/yoann'))), false, 'Bob lit la fiche admin de Yoann');
});

test('E. Tout le reste est fermé', async () => {
  assert.strictEqual(await passe(setDoc(doc(qui('bob'), 'pirate/x'), { a: 1 })), false, 'collection inventée accessible');
  assert.strictEqual(await passe(getDocs(collection(anonyme(), 'users'))), false, 'liste des utilisateurs lisible');
});

if (APP === 'listo') {
  test('G. LISTO : rapports d\'erreurs (dépôt seulement, jamais relus depuis l\'appli)', async () => {
    const err = { uid: 'bob', titre: 'Boum', ou: 'Mes listes', ver: '0.17.0', app: 'listo', appareil: 'Android 15', n: 1, quand: 1 };
    assert.strictEqual(await passe(setDoc(doc(anonyme(), 'erreurs/a1'), { ...err, uid: 'anonyme' })), false, 'rapport déposé sans compte');
    assert.strictEqual(await passe(setDoc(doc(qui('bob'), 'erreurs/a2'), { ...err, uid: 'alice' })), false, 'rapport signé au nom d\'Alice');
    assert.strictEqual(await passe(setDoc(doc(qui('bob'), 'erreurs/a3'), { ...err, liste: 'lait, pain' })), false, 'champ en plus (contenu de liste) accepté');
    assert.strictEqual(await passe(setDoc(doc(qui('bob'), 'erreurs/a4'), { ...err, titre: 'x'.repeat(121) })), false, 'titre de 121 caractères accepté');
    assert.strictEqual(await passe(setDoc(doc(qui('bob'), 'erreurs/a5'), { ...err, n: 'beaucoup' })), false, 'compteur qui n\'est pas un nombre accepté');
    assert.ok(await passe(setDoc(doc(qui('bob'), 'erreurs/a6'), err)), 'un rapport valide doit passer');
    assert.strictEqual(await passe(getDoc(doc(qui('bob'), 'erreurs/a6'))), false, 'son propre rapport relisible');
    assert.strictEqual(await passe(getDocs(collection(qui('bob'), 'erreurs'))), false, 'liste des rapports lisible');
    assert.strictEqual(await passe(updateDoc(doc(qui('bob'), 'erreurs/a6'), { titre: 'modifié' })), false, 'rapport modifié');
    assert.strictEqual(await passe(deleteDoc(doc(qui('bob'), 'erreurs/a6'))), false, 'rapport effacé');
  });
}

if (APP === 'fluxe') {
  test('F. Fluxe : rapport d\'erreurs et catalogue des clubs', async () => {
    const err = { uid: 'bob', titre: 't', msg: 'm', ou: 'o', ver: '3.15.0', app: 'fluxe', n: 1, quand: 1, t: 1 };
    assert.strictEqual(await passe(setDoc(doc(qui('bob'), 'erreurs/e1'), { ...err, uid: 'alice' })), false, 'erreur signée au nom d\'Alice');
    assert.strictEqual(await passe(getDocs(collection(qui('bob'), 'erreurs'))), false, 'rapports d\'erreurs lisibles');
    assert.ok(await passe(setDoc(doc(qui('bob'), 'erreurs/e2'), err)), 'un rapport valide doit passer');
    const club = { n: 'Mon club', e: 'basicfit', v: 'Lyon', u: 'bob', t: 1 };
    assert.strictEqual(await passe(setDoc(doc(qui('bob', false), 'clubs/c2'), club)), false, 'club créé sans e-mail vérifié');
    assert.strictEqual(await passe(setDoc(doc(qui('bob'), 'clubs/c3'), { ...club, u: 'alice' })), false, 'club signé au nom d\'Alice');
    assert.strictEqual(await passe(setDoc(doc(qui('bob'), 'clubs/c4'), { ...club, n: 'x'.repeat(61) })), false, 'nom de 61 caractères accepté');
    assert.strictEqual(await passe(updateDoc(doc(qui('bob'), 'clubs/c1'), { n: 'Club piraté' })), false, 'club d\'un autre modifié');
    assert.strictEqual(await passe(setDoc(doc(qui('bob'), 'clubs/c1/avis/abc_alice'), { m: 'x', k: 'absent', u: 'alice', t: 1 })), false, 'avis au nom d\'Alice');
    assert.strictEqual(await passe(setDoc(doc(qui('bob'), 'clubs/c1/avis/abc_bob'), { m: 'x', k: 'pirate', u: 'bob', t: 1 })), false, 'type d\'avis inventé accepté');
    assert.ok(await passe(setDoc(doc(qui('bob'), 'clubs/c5'), club)), 'un club valide doit passer');
    assert.ok(await passe(setDoc(doc(qui('bob'), 'clubs/c1/avis/abc_bob'), { m: 'Presse', k: 'absent', u: 'bob', t: 1 })), 'un avis valide doit passer');
  });
}
