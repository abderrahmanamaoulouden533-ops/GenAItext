import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

# Imports LangChain
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langchain_groq import ChatGroq
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser

# 1. Initialisation
load_dotenv()
app = FastAPI(title="GenAItext API", description="API du chatbot BoutiqueTech")

# Autoriser le futur site web (Frontend) à communiquer avec l'API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # En production, on mettrait l'URL de Vercel
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

print("⏳ Initialisation du RAG et du LLM pour l'API...")

# 2. Chargement des composants (fait une seule fois au démarrage)
embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")
vectorstore = Chroma(persist_directory="chroma_db", embedding_function=embeddings)
retriever = vectorstore.as_retriever(search_kwargs={"k": 3})

llm = ChatGroq(model="openai/gpt-oss-20b", temperature=0.3)

template = """Tu es un assistant client virtuel très poli pour la boutique en ligne BoutiqueTech.
Réponds à la question du client en utilisant UNIQUEMENT les informations du contexte ci-dessous.
Si tu ne trouves pas la réponse dans le contexte, dis poliment : "Je n'ai pas cette information dans ma base de données. Veuillez contacter notre support à contact@boutiquetech.fr."

Contexte :
{context}

Question du client : {question}

Ta réponse :"""
prompt = ChatPromptTemplate.from_template(template)

def format_docs(docs):
    return "\n\n".join(doc.page_content for doc in docs)

rag_chain = (
    {"context": retriever | format_docs, "question": RunnablePassthrough()}
    | prompt
    | llm
    | StrOutputParser()
)
print("✅ API prête !")

# 3. Définition des routes
class ChatRequest(BaseModel):
    message: str

@app.get("/")
def read_root():
    return {"message": "Bienvenue sur l'API GenAItext. Allez sur /docs pour tester."}

@app.post("/chat")
async def chat_endpoint(request: ChatRequest):
    try:
        # Appel au chatbot
        response = rag_chain.invoke(request.message)
        return {"response": response}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))