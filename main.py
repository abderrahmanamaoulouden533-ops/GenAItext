import os
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from dotenv import load_dotenv
from datetime import datetime, timedelta
from jose import JWTError, jwt
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langchain_groq import ChatGroq
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.tools import tool
from langchain_core.messages import HumanMessage, ToolMessage

load_dotenv()

# --- CONFIGURATION JWT ---
SECRET_KEY = "super_secret_key_pour_le_projet_genaitext"
ALGORITHM = "HS256"
security = HTTPBearer()

def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload.get("sub")
    except JWTError:
        raise HTTPException(status_code=401, detail="Token invalide ou expiré")

# --- CONFIGURATION FONCTION CALLING (SIMULATION DE COMMANDES) ---
@tool
def get_order_status(order_id: str) -> str:
    """Renvoie le statut d'une commande à partir de son identifiant (ex: ORD-123)."""
    if order_id.upper() == "ORD-123":
        return "Commande ORD-123 : En cours de livraison. Colis confié à Colissimo, livraison prévue demain."
    elif order_id.upper() == "ORD-456":
        return "Commande ORD-456 : En attente de paiement. Veuillez finaliser votre paiement."
    else:
        return f"Désolé, la commande {order_id} est introuvable dans notre système."

# --- INITIALISATION FASTAPI & RAG ---
app = FastAPI(title="GenAItext API Pro")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

print("⏳ Initialisation du RAG et du LLM...")
embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")
vectorstore = Chroma(persist_directory="chroma_db", embedding_function=embeddings)
retriever = vectorstore.as_retriever(search_kwargs={"k": 3})

# On attache l'outil (tool) au modèle Llama 3
llm = ChatGroq(model="openai/gpt-oss-20b", temperature=0.3)
llm_with_tools = llm.bind_tools([get_order_status])

template = """Tu es un assistant client pour BoutiqueTech. Tu as accès à une base de connaissances (Contexte) et à un outil (get_order_status) pour vérifier les commandes.
Si le client demande où est sa commande, utilise l'outil avec son identifiant.
Sinon, réponds UNIQUEMENT avec le Contexte fourni.
Si tu ne sais pas, dis : "Je n'ai pas cette information, contactez le support."

Contexte : {context}
Question : {question}
"""
prompt = ChatPromptTemplate.from_template(template)

def format_docs(docs):
    return "\n\n".join(doc.page_content for doc in docs)

# --- ROUTES API ---

class LoginRequest(BaseModel):
    username: str
    password: str

@app.post("/token")
async def login(request: LoginRequest):
    # Utilisateur de test (dans un vrai projet, on vérifie la base de données)
    if request.username == "admin" and request.password == "password":
        expire = datetime.utcnow() + timedelta(hours=2)
        token = jwt.encode({"sub": request.username, "exp": expire}, SECRET_KEY, algorithm=ALGORITHM)
        return {"access_token": token, "token_type": "bearer"}
    raise HTTPException(status_code=401, detail="Identifiants incorrects")

class ChatRequest(BaseModel):
    message: str

@app.post("/chat")
async def chat_endpoint(request: ChatRequest, user: str = Depends(verify_token)):
    # 1. Recherche RAG
    docs = retriever.invoke(request.message)
    context = format_docs(docs)

    # 2. Préparation du prompt
    messages = prompt.format_messages(context=context, question=request.message)
    
    # 3. Appel au LLM pour voir s'il veut utiliser un outil
    ai_msg = llm_with_tools.invoke(messages)

    # 4. Si le LLM veut appeler un outil (ex: suivi de commande)
    if ai_msg.tool_calls:
        tool_call = ai_msg.tool_calls[0]
        # On exécute la fonction Python correspondante
        tool_result = get_order_status.invoke(tool_call["args"])
        
        # On renvoie le résultat de l'outil au LLM pour qu'il formule la réponse finale
        messages.append(ai_msg)
        messages.append(ToolMessage(content=str(tool_result), tool_call_id=tool_call["id"]))
        
        # Streaming de la réponse finale
        async def generate_tool():
            async for chunk in llm_with_tools.astream(messages): # CORRECTION ICI (async for + astream)
                if chunk.content:
                    yield chunk.content
        return StreamingResponse(generate_tool(), media_type="text/event-stream")
    
    # 5. Si c'est une question normale (pas d'outil), on streame la réponse RAG
    async def generate_rag():
        async for chunk in llm.astream(messages): # CORRECTION ICI (async for)
            if chunk.content:
                yield chunk.content
                
    return StreamingResponse(generate_rag(), media_type="text/event-stream")