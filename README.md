## StandTalk

StandTalk est un **outil de conversation assistée en temps réel** pour les stands associatifs (santé, ONG, services sociaux), conçu pour des échanges rapides, inclusifs et “low-friction”.

### Fonctionnalités (MVP)

- **Voix → texte (équipe)** : Web Speech API (SpeechRecognition) avec mode fallback (texte) si non supporté
- **Chat texte** : style messagerie, gros texte, une seule page
- **Suggestions IA** : 3–5 réponses courtes en français, basées sur un **résumé court** (pas d’historique complet) + contexte de stand
- **Contexte** : champ “Contexte du stand” (ex: *planning familial*) + sujet optionnel
- **Performance / coût** : anti-spam côté client + **cache mémoire 2 min** côté serveur ; pas de streaming continu
- **Bonus** : bouton “Répéter” / “Reformuler”, reset conversation, thème clair/sombre + contraste élevé

## Lancer en local

### Prérequis

- Node.js 20+ recommandé

### Installation

```bash
npm install
```

### Démarrage

```bash
npm run dev
```

Puis ouvrir `http://localhost:3000`.

## Suggestions IA (OpenAI) – optionnel

Par défaut, l’app tourne en **mode mock** (utile en démo/offline).  
Pour activer les suggestions OpenAI, créez un fichier `.env.local` à la racine :

```bash
OPENAI_API_KEY=...votre_cle...
OPENAI_MODEL=gpt-4.1-mini
```

Notes :

- **Le modèle est optionnel** (défaut : `gpt-4.1-mini`)
- L’API n’envoie à OpenAI qu’un **résumé court** (contexte + 10 derniers messages max, tronqués puis résumés)

## Envoi d’e‑mail (Permanences) – optionnel

Le bouton “Envoyer par e‑mail” (dans la modale Permanences) envoie un e‑mail **côté serveur** (sans ouvrir le client mail).  
Pour l’activer, configurez le SMTP dans `.env.local` (ou `.env`) :

```bash
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM="StandTalk <no-reply@example.com>"
```

## Vérifier que le déploiement est à jour

Pour éviter le “je ne vois aucun changement” à cause du cache, tu peux définir une version publique :

```bash
NEXT_PUBLIC_APP_VERSION=2026-04-29-1
```

Elle s’affiche dans l’en-tête de l’app (badge `v...`), ce qui permet de confirmer immédiatement que le bon build est chargé.

## Structure utile

- `app/page.tsx` : UI (écran unique)
- `app/api/suggestions/route.ts` : endpoint suggestions (cache + OpenAI/mock)
- `lib/suggestionCache.ts` : cache mémoire simple (TTL)

