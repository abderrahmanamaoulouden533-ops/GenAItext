# 🤖 GenAItext - Assistant Client Intelligent pour E-commerce

![Python](https://img.shields.io/badge/Python-3.11-blue?style=flat-square&logo=python)
![React](https://img.shields.io/badge/React-18-blue?style=flat-square&logo=react)
![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-green?style=flat-square&logo=fastapi)
![LangChain](https://img.shields.io/badge/LangChain-Enabled-orange?style=flat-square)
![Docker](https://img.shields.io/badge/Docker-Ready-blue?style=flat-square&logo=docker)

**GenAItext** est une solution Full-Stack de chatbot d'assistance client propulsée par l'Intelligence Artificielle Générative. Conçu pour une boutique e-commerce fictive ("BoutiqueTech"), ce projet illustre l'utilisation de technologies de pointe pour automatiser et fiabiliser le support client.

Contrairement aux chatbots classiques, **GenAItext utilise un pipeline RAG (Retrieval-Augmented Generation)**. Cela garantit que l'IA répond en se basant *uniquement* sur la documentation officielle de l'entreprise, éliminant ainsi les hallucinations.

## ✨ Fonctionnalités Avancées (Niveau Production)

*   🧠 **Architecture RAG** : Recherche sémantique dans une base vectorielle (ChromaDB) et génération de réponses contextualisées (Llama 3 via Groq).
*   🗄️ **Function Calling & SQLite** : L'IA est capable d'exécuter du code Python et d'interroger une vraie base de données relationnelle SQLite pour vérifier le statut d'une commande (`ORD-123`).
*   🛡️ **Sécurité JWT** : Authentification sécurisée avec tokens (OAuth2 / Bearer token) pour protéger l'accès à l'API.
*   ⚡ **Streaming en temps réel (SSE)** : Les réponses s'affichent mot par mot, offrant une expérience utilisateur fluide (effet "ChatGPT").
*   🧠 **Mémoire Conversationnelle** : Le chatbot se souvient des 6 derniers échanges pour comprendre le contexte (ex: *"Et pour la France ?"*).
*   📚 **Citations de Sources** : Le bot affiche les documents exacts utilisés pour générer sa réponse (transparence totale).
*   👍 **Collecte de Feedback (RLHF)** : Les utilisateurs peuvent noter les réponses (Pouce en l'air / Pouce en bas), sauvegardées dans un fichier JSON.
*   🌙 **Mode Sombre / Clair** : Interface React moderne et persistante avec exportation de la conversation en `.txt`.

---

## 🏗️ Architecture du Projet

```text
GenAItext/
│
├── backend/                  # API Python (FastAPI)
│   ├── main.py               # API, Routes, JWT, RAG, Streaming, Tools
│   ├── build_index.py        # Script de vectorisation des documents
│   ├── init_db.py            # Script d'initialisation de la base SQLite
│   ├── chatbot.py            # Version CLI du chatbot (pour tests)
│   ├── chroma_db/            # Base de données vectorielle
│   ├── boutiquetech.db       # Base de données SQLite (Commandes)
│   └── requirements.txt      # Dépendances Python
│
├── frontend/                 # Application React (Vite)
│   ├── src/App.jsx           # Composant principal (Streaming, UI, Feedback)
│   ├── src/App.css           # Design (Dark Mode, Bulles, Boutons)
│   └── package.json          # Dépendances Node.js
│
├── data/                     # Base de connaissances (RAG)
│   └── faq/                  # Fichiers Markdown (livraison, retours, etc.)
│
├── Dockerfile                # Image Docker pour le Backend
└── .env                      # Variables d'environnement (Clés API)
