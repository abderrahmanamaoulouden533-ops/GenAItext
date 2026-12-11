import os
from langchain_community.document_loaders import TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma

# Configuration
DATA_DIR = "data/faq"
CHROMA_DIR = "chroma_db"
CHUNK_SIZE = 500
CHUNK_OVERLAP = 50

print("=" * 60)
print("Construction de l'index vectoriel pour GenAItext")
print("=" * 60)

# 1. Charger tous les fichiers .md
print("\nChargement des documents...")
documents = []
for filename in os.listdir(DATA_DIR):
    if filename.endswith(".md"):
        filepath = os.path.join(DATA_DIR, filename)
        loader = TextLoader(filepath, encoding="utf-8")
        docs = loader.load()
        documents.extend(docs)
        print(f"   OK - {filename} ({len(docs[0].page_content)} caracteres)")

print(f"\nTotal : {len(documents)} document(s)")

# 2. Decouper en chunks
print("\nDecoupage en chunks...")
text_splitter = RecursiveCharacterTextSplitter(
    chunk_size=CHUNK_SIZE,
    chunk_overlap=CHUNK_OVERLAP,
    separators=["\n## ", "\n### ", "\n\n", "\n", " ", ""]
)
chunks = text_splitter.split_documents(documents)
print(f"   OK - {len(chunks)} chunks crees")

# 3. Creer les embeddings
print("\nCreation des embeddings (peut prendre 1-2 min)...")
embeddings = HuggingFaceEmbeddings(
    model_name="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
)
print("   OK - Modele d'embeddings charge")

# 4. Stocker dans ChromaDB
print("\nStockage dans ChromaDB...")
vectorstore = Chroma.from_documents(
    documents=chunks,
    embedding=embeddings,
    persist_directory=CHROMA_DIR
)
vectorstore.persist()
print(f"   OK - Base vectorielle creee dans '{CHROMA_DIR}/'")

print("\n" + "=" * 60)
print("Indexation terminee avec succes !")
print("=" * 60)