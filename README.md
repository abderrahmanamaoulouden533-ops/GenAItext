# 🤖 GenAItext - Assistant Client Intelligent pour E-commerce (Déployé)

![Python](https://img.shields.io/badge/Python-3.11-blue?style=flat-square&logo=python)
![React](https://img.shields.io/badge/React-18-blue?style=flat-square&logo=react)
![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-green?style=flat-square&logo=fastapi)
![LangChain](https://img.shields.io/badge/LangChain-Enabled-orange?style=flat-square&logo=langchain)
![Docker](https://img.shields.io/badge/Docker-Ready-blue?style=flat-square&logo=docker)

**GenAItext** est une solution Full-Stack d'assistance client propulsée par l'Intelligence Artificielle Générative. Conçu pour une boutique e-commerce fictive ("BoutiqueTech"), ce projet illustre l'utilisation de technologies de pointe pour automatiser et fiabiliser le support client.

Contrairement aux chatbots classiques, **GenAItext utilise un pipeline RAG (Retrieval-Augmented Generation)** pour garantir que l'IA répond en se basant *uniquement* sur la documentation officielle de l'entreprise, éliminant ainsi les hallucinations.

## 🌐 Application Déployée (Démo en ligne)

Le projet est entièrement déployé et accessible sur Internet :
- **Frontend (React/Vercel)** : [https://genaitext-chi.vercel.app](https://genaitext-chi.vercel.app)
- **Backend API (FastAPI/Docker/Back4App)** : [https://genaitext-17yw08t1.back4app.app/docs](https://genaitext-17yw08t1.back4app.app/docs)
- **Identifiants de test** : 
  - Utilisateur : `admin`
  - Mot de passe : `password`

---

## ✨ Fonctionnalités Avancées (Niveau Production)

*   🧠 **Architecture RAG** : Recherche sémantique (ChromaDB) et génération via Llama 3 (Groq).
*   🗄️ **Function Calling & SQLite** : L'IA exécute des requêtes SQL pour vérifier le statut des commandes (`ORD-123`, `ORD-789`, etc.).
*   🛡️ **Sécurité JWT** : Authentification sécurisée (OAuth2 / Bearer token).
*   ⚡ **Streaming en temps réel (SSE)** : Affichage mot par mot (effet "ChatGPT").
*   🧠 **Mémoire Conversationnelle** : L'IA se souvient des 6 derniers échanges.
*   📚 **Citations de Sources** : Affichage des documents utilisés pour générer la réponse.
*   👍 **Collecte de Feedback (RLHF)** : Sauvegarde des votes (pouce haut/bas) dans un fichier JSON.
*   🌙 **Mode Sombre / Clair** & **Export de conversation** en `.txt`.
---

## 👤 Auteur

- **LinkedIn** : [Abderrahman Amaoulouden](https://www.linkedin.com/in/abderrahman-amaoulouden/)
- **GitHub** : [abderrahmanamaoulouden533-ops](https://github.com/abderrahmanamaoulouden533-ops)
---

## 🏗️ Architecture du Déploiement

```text
[ Utilisateur / Navigateur ]
           │
           ▼
[ Frontend React (Vercel) ] ──(Requêtes HTTP/JWT)──> [ Backend API (Back4App/Docker) ]
                                                            │
                                              ┌─────────────┴─────────────┐
                                              ▼                           ▼
                                     [ ChromaDB (RAG) ]         [ SQLite (Commandes) ]
                                              │                           │
                                              └─────────────┬─────────────┘
                                                            ▼
                                                 [ LLM Llama 3 (Groq) ]

---


