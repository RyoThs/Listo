#!/usr/bin/env bash
# Télécharge l'émulateur Firestore de Google (version figée) et vérifie son empreinte SHA-256.
# Utilisé par GitHub (tâche « regles ») ; marche aussi sur un ordinateur : bash tests/regles/telecharger-emulateur.sh
set -euo pipefail
VERSION="1.22.0"
EMPREINTE="9b6498b7f62714d67f48f59b3818883cd682dbcd46b9f59511de81c97bb5166c"
DOSSIER="${1:-$HOME/.cache/firebase/emulators}"
JAR="$DOSSIER/cloud-firestore-emulator-v$VERSION.jar"
mkdir -p "$DOSSIER"
if [ ! -f "$JAR" ]; then
  curl -fsSL -o "$JAR" "https://storage.googleapis.com/firebase-preview-drop/emulator/cloud-firestore-emulator-v$VERSION.jar"
fi
echo "$EMPREINTE  $JAR" | sha256sum -c -
