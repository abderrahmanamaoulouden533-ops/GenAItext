# 🤖 GenAItext - Chatbot Intelligent pour le Support Client E-commerce

## 📝 Description
**GenAItext** est une application web complète (Full-Stack) conçue pour automatiser le support client d'une boutique en ligne. Propulsé par l'Intelligence Artificielle Générative, ce chatbot est capable de comprendre les questions des utilisateurs en langage naturel et d'y répondre de manière précise en se basant **uniquement** sur la documentation officielle de l'entreprise (FAQ, politiques de livraison et de retour).

L'architecture repose sur le concept de **RAG (Retrieval-Augmented Generation)**, garantissant des réponses fiables et éliminant les hallucinations du modèle de langage.

## ✨ Fonctionnalités Principales
- **Interface de Chat Moderne** : Application React fluide et intuitive avec indicateur de frappe.
- **Pipeline RAG** : Recherche sémantique dans une base vectorielle (ChromaDB) pour extraire le contexte pertinent.
- **Génération de Réponses Fiables** : Utilisation du modèle **Llama 3** via l'API ultra-rapide de **Groq**.
- **Anti-Hallucination** : Si l'information n'est pas dans la base de connaissances, le chatbot l'admet poliment au lieu d'inventer.
- **API Backend Robuste** : Serveur FastAPI asynchrone et documenté automatiquement (Swagger UI).
- **Déploiement** : Conteneurisation prête via Docker.

## 🛠️ Stack Technique
- **Frontend** : React.js, Vite, CSS3 (Design Responsive)
- **Backend** : Python 3.11, FastAPI, Uvicorn
- **Intelligence Artificielle** : LangChain, Groq (Modèle Llama 3), HuggingFace Embeddings (Sentence-Transformers)
- **Base de données vectorielle** : ChromaDB
- **DevOps** : Docker, Git / GitHub

## 🚀 Installation et Lancement en local

### Prérequis
- Python 3.10+
- Node.js 18+
- Une clé API Groq gratuite (disponible sur [console.groq.com](https://console.groq.com))

### 1. Cloner le projet
```bash
git clone https://github.com/abderrahmanamaoulouden533-ops/GenAItext.git
cd GenAItext
