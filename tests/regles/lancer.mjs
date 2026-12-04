/* Règles Firestore attaquées pour de vrai (2026-11-29, demande de Yoann).
   Lance l'émulateur Firestore de Google (programme Java, sur l'ordinateur seulement : aucune vraie donnée),
   attend qu'il réponde, lance les attaques, puis l'arrête.
   Usage : npm run test:regles   (Java 21 nécessaire ; l'émulateur se télécharge une fois, voir README des tests). */
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const JAR = process.env.FIRESTORE_EMULATOR_JAR || path.join(os.homedir(), '.cache/firebase/emulators/cloud-firestore-emulator-v1.22.0.jar');
if (!fs.existsSync(JAR)) {
  console.error('Émulateur Firestore introuvable : ' + JAR + '\nTélécharger : https://storage.googleapis.com/firebase-preview-drop/emulator/cloud-firestore-emulator-v1.22.0.jar');
  process.exit(2);
}
const emu = spawn('java', ['-jar', JAR, '--host=127.0.0.1', '--port=8089'], { stdio: 'ignore', detached: true });
const arreter = () => { try { process.kill(-emu.pid, 'SIGTERM'); } catch { /* déjà arrêté */ } };
process.on('exit', arreter);
let pret = false;
for (let i = 0; i < 120 && !pret; i++) {
  try { pret = (await fetch('http://127.0.0.1:8089/')).ok; } catch { await new Promise((r) => setTimeout(r, 500)); }
}
if (!pret) { arreter(); console.error('L’émulateur Firestore n’a pas démarré'); process.exit(2); }
// « --run commande… » : lance une autre commande pendant que l'émulateur tourne (essais Playwright du partage en direct).
const args = process.argv.slice(2);
const t = args[0] === '--run'
  ? spawn(args[1], args.slice(2), { stdio: 'inherit', shell: process.platform === 'win32' })
  : spawn(process.execPath, ['--test', '--test-force-exit', ...args], { stdio: 'inherit' });
t.on('exit', (code) => { arreter(); process.exit(code ?? 1); });
