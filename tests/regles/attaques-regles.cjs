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

if (APP === 'listo') {
  // Partage en direct (v0.18.0) : partages/{pid} + membres/{uid} + articles/{aid}. Entrer = connaître le code du lien.
  const { writeBatch, serverTimestamp, getDocs: lireTout } = require('firebase/firestore');
  const CODE = 'a'.repeat(32);
  const partage = { t: 'Courses', c: '#5B8C6E', i: 'basket', code: CODE, par: 'alice', cree: 1 };
  const article = (par) => ({ n: 'Lait', q: 2, u: '', r: 'dairy', no: '', k: false, o: 0, s: false, m: serverTimestamp(), par });
  const creer = async (db, uid, pid, p = partage) => {
    const b = writeBatch(db);
    b.set(doc(db, `partages/${pid}`), { ...p, par: uid });
    b.set(doc(db, `partages/${pid}/membres/${uid}`), { code: p.code, depuis: 1 });
    return b.commit();
  };

  test('H1. Partage : créer une liste partagée (à son nom seulement, avec un code solide)', async () => {
    assert.ok(await passe(creer(qui('alice'), 'alice', 'p1')), 'Alice doit pouvoir partager une liste');
    assert.strictEqual(await passe(creer(anonyme(), 'anonyme', 'p2')), false, 'partage créé sans identité');
    assert.strictEqual(await passe(setDoc(doc(qui('bob'), 'partages/p3'), { ...partage, par: 'alice' })), false, 'partage créé au nom d\'Alice');
    assert.strictEqual(await passe(creer(qui('bob'), 'bob', 'p4', { ...partage, code: 'court' })), false, 'code trop court accepté');
    assert.strictEqual(await passe(creer(qui('bob'), 'bob', 'p5', { ...partage, role: 'admin' })), false, 'champ en plus accepté');
    assert.strictEqual(await passe(creer(qui('bob'), 'bob', 'p6', { ...partage, t: 'x'.repeat(61) })), false, 'titre géant accepté');
    // Comme l'appli : la liste, ma fiche membre ET les articles dans le même envoi
    const db = qui('alice');
    const b = writeBatch(db);
    b.set(doc(db, 'partages/p7'), partage);
    b.set(doc(db, 'partages/p7/membres/alice'), { code: CODE, depuis: 1 });
    b.set(doc(db, 'partages/p7/articles/x1'), article('alice'));
    assert.ok(await passe(b.commit()), 'création avec les articles en un seul envoi refusée');
    // Mais un article glissé dans un envoi sans le bon code reste refusé
    await creer(qui('alice'), 'alice', 'p8');
    const bob = qui('bob');
    const b2 = writeBatch(bob);
    b2.set(doc(bob, 'partages/p8/membres/bob'), { code: 'f'.repeat(32), depuis: 1 });
    b2.set(doc(bob, 'partages/p8/articles/x1'), article('bob'));
    assert.strictEqual(await passe(b2.commit()), false, 'article + faux code dans le même envoi accepté');
  });

  test('H2. Partage : entrer seulement avec le bon code ; un inconnu ne voit rien', async () => {
    await creer(qui('alice'), 'alice', 'q1');
    const bob = qui('bob');
    assert.strictEqual(await passe(getDoc(doc(bob, 'partages/q1'))), false, 'Bob lit sans être membre');
    assert.strictEqual(await passe(getDocs(collection(bob, 'partages'))), false, 'liste de tous les partages lisible');
    assert.strictEqual(await passe(setDoc(doc(bob, 'partages/q1/membres/bob'), { code: 'b'.repeat(32), depuis: 1 })), false, 'entré avec un faux code');
    assert.strictEqual(await passe(setDoc(doc(bob, 'partages/q1/membres/carole'), { code: CODE, depuis: 1 })), false, 'Bob fait entrer Carole à sa place');
    assert.strictEqual(await passe(setDoc(doc(bob, 'partages/q1/articles/x1'), article('bob'))), false, 'article écrit sans être membre');
    assert.ok(await passe(setDoc(doc(bob, 'partages/q1/membres/bob'), { code: CODE, depuis: 1 })), 'Bob doit entrer avec le bon code');
    assert.ok(await passe(getDoc(doc(bob, 'partages/q1'))), 'Bob membre doit lire la liste');
    assert.strictEqual(await passe(getDoc(doc(qui('carole'), 'partages/q1'))), false, 'Carole (pas membre) lit');
  });

  test('H3. Partage : articles écrits par les membres, vérifiés champ par champ', async () => {
    await creer(qui('alice'), 'alice', 'r1');
    const a = qui('alice');
    assert.ok(await passe(setDoc(doc(a, 'partages/r1/articles/x1'), article('alice'))), 'Alice doit ajouter un article');
    assert.ok(await passe(lireTout(collection(a, 'partages/r1/articles'))), 'Alice doit lire les articles');
    assert.strictEqual(await passe(lireTout(collection(qui('bob'), 'partages/r1/articles'))), false, 'Bob (pas membre) lit les articles');
    assert.strictEqual(await passe(setDoc(doc(a, 'partages/r1/articles/x2'), article('bob'))), false, 'article signé au nom de Bob');
    assert.strictEqual(await passe(setDoc(doc(a, 'partages/r1/articles/x3'), { ...article('alice'), m: 5 })), false, 'date inventée par le téléphone acceptée');
    assert.strictEqual(await passe(setDoc(doc(a, 'partages/r1/articles/x4'), { ...article('alice'), n: 'x'.repeat(81) })), false, 'nom de 81 caractères accepté');
    assert.strictEqual(await passe(setDoc(doc(a, 'partages/r1/articles/x5'), { ...article('alice'), q: 'beaucoup' })), false, 'quantité qui n\'est pas un nombre acceptée');
    assert.strictEqual(await passe(setDoc(doc(a, 'partages/r1/articles/x6'), { ...article('alice'), u: 'tonne' })), false, 'unité inventée acceptée');
    assert.strictEqual(await passe(setDoc(doc(a, 'partages/r1/articles/x7'), { ...article('alice'), pirate: '<script>' })), false, 'champ en plus accepté');
    assert.strictEqual(await passe(setDoc(doc(a, 'partages/r1/articles/x8'), { ...article('alice'), p: -3 })), false, 'prix négatif accepté');
    assert.ok(await passe(setDoc(doc(a, 'partages/r1/articles/x9'), { ...article('alice'), p: 2.5, u: 'kg', no: 'bio' })), 'article complet valide doit passer');
  });

  test('H4. Partage : un membre ne change pas le code, ne supprime pas tout, ne chasse personne', async () => {
    await creer(qui('alice'), 'alice', 's1');
    const bob = qui('bob');
    await setDoc(doc(bob, 'partages/s1/membres/bob'), { code: CODE, depuis: 1 });
    await setDoc(doc(qui('alice'), 'partages/s1/articles/x1'), article('alice'));
    assert.ok(await passe(updateDoc(doc(bob, 'partages/s1'), { t: 'Courses du week-end' })), 'un membre doit pouvoir renommer');
    assert.strictEqual(await passe(updateDoc(doc(bob, 'partages/s1'), { code: 'c'.repeat(32) })), false, 'Bob change le code');
    assert.strictEqual(await passe(updateDoc(doc(bob, 'partages/s1'), { par: 'bob' })), false, 'Bob se déclare créateur');
    assert.strictEqual(await passe(deleteDoc(doc(bob, 'partages/s1'))), false, 'Bob supprime le partage');
    assert.strictEqual(await passe(deleteDoc(doc(bob, 'partages/s1/articles/x1'))), false, 'Bob efface pour de bon un article');
    assert.strictEqual(await passe(deleteDoc(doc(bob, 'partages/s1/membres/alice'))), false, 'Bob chasse Alice');
    assert.strictEqual(await passe(updateDoc(doc(bob, 'partages/s1/membres/bob'), { depuis: 2 })), false, 'fiche membre modifiée');
    assert.ok(await passe(deleteDoc(doc(bob, 'partages/s1/membres/bob'))), 'Bob doit pouvoir quitter');
    assert.strictEqual(await passe(getDoc(doc(bob, 'partages/s1'))), false, 'Bob lit encore après être parti');
  });

  test('H5. Partage : la créatrice supprime tout pour tout le monde', async () => {
    await creer(qui('alice'), 'alice', 'u1');
    await setDoc(doc(qui('bob'), 'partages/u1/membres/bob'), { code: CODE, depuis: 1 });
    const a = qui('alice');
    await setDoc(doc(a, 'partages/u1/articles/x1'), article('alice'));
    assert.ok(await passe(deleteDoc(doc(a, 'partages/u1/articles/x1'))), 'Alice doit effacer les articles');
    const b = writeBatch(a);
    b.delete(doc(a, 'partages/u1/membres/bob'));
    b.delete(doc(a, 'partages/u1/membres/alice'));
    b.delete(doc(a, 'partages/u1'));
    assert.ok(await passe(b.commit()), 'Alice doit tout supprimer d\'un coup');
  });
}
