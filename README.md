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
*   🛡️ **Sécurité JWT** : Authentification sécurisée avec tokens (OAuth2 / Bearer token) pour protéger l'accès à l'API.
*   ⚡ **Streaming en temps réel (SSE)** : Les réponses s'affichent mot par mot, offrant une expérience utilisateur fluide (effet "ChatGPT").
*   🛠️ **Function Calling (Appel d'outils)** : L'IA est capable d'exécuter du code Python de manière autonome (ex: interroger un système de suivi de commande).
*   🚫 **Anti-Hallucination** : Si l'information n'est pas dans la base documentaire, le bot l'admet poliment et redirige vers le support humain.
*   🎨 **Frontend Moderne** : Interface React stylisée, rendu Markdown des réponses, et indicateur de frappe.

---

## 🏗️ Architecture du Projet

```text
GenAItext/
│
├── backend/                  # API Python (FastAPI)
│   ├── main.py               # Point d'entrée de l'API, Routes et JWT
│   ├── build_index.py        # Script de vectorisation des documents
│   ├── chatbot.py            # Version CLI du chatbot (pour tests)
│   ├── chroma_db/            # Base de données vectorielle locale
│   └── requirements.txt      # Dépendances Python
│
├── frontend/                 # Application React (Vite)
│   ├── src/App.jsx           # Composant principal et logique de Streaming
│   ├── src/App.css           # Design de l'interface
│   └── package.json          # Dépendances Node.js
│
├── data/                     # Base de connaissances (RAG)
│   └── faq/                  # Fichiers Markdown (livraison, retours, etc.)
│
├── Dockerfile                # Image Docker pour le Backend
└── .env                      # Variables d'environnement (Clés API)
