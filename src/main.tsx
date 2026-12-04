import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { requestPersistentStorage } from './lib/device';
import { startLiveShare } from './lib/share/live';
import { startAutoUpdate } from './lib/updates';
import { startCounter } from './lib/counterStart';
import { startCloudBackup } from './lib/account';
import { blockZoom } from './lib/noZoom';
import { installGlobalErrorHandlers, startSafely } from './lib/errors';
import { startErrorReports } from './lib/errorStart';

installGlobalErrorHandlers(); // en premier : une erreur ne passe plus inaperçue
startSafely('rapports d’erreurs', startErrorReports); // journal sur le téléphone ; envoi seulement si la case est cochée (compte)

createRoot(document.getElementById('root')!).render(<App />);

// Tâches de fond : chacune est isolée. Si l'une échoue, l'appli marche quand même.
startSafely('stockage protégé', requestPersistentStorage); // Android : protège les listes contre le nettoyage automatique
startSafely('partage en direct', startLiveShare);          // listes partagées : envoie mes changements, reçoit ceux des autres
startSafely('mises à jour', startAutoUpdate);              // cherche une nouvelle version à chaque retour sur l'appli
startSafely('zoom bloqué', () => blockZoom());
startSafely('sauvegarde automatique', startCloudBackup);  // seulement avec un compte (facultatif)
startSafely('compteur anonyme', startCounter);             // « +1 » anonyme par semaine (aucun numéro), voir src/lib/counter.ts
