import os
import io
import json
import sqlite3
from collections import Counter
from fastapi import FastAPI, HTTPException, Depends, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from dotenv import load_dotenv
from datetime import datetime, timedelta
from jose import JWTError, jwt
from pypdf import PdfReader
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langchain_groq import ChatGroq
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.tools import tool
from langchain_core.messages import HumanMessage, AIMessage, ToolMessage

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

# --- MEMOIRE CONVERSATIONNELLE & PDF ---
session_store = {}
user_pdf_context = {} 

def get_chat_history(user_id: str):
    if user_id not in session_store:
        session_store[user_id] = []
    return session_store[user_id]

# --- FONCTION CALLING AVEC SQLITE ---
@tool
def get_order_status(order_id: str) -> str:
    """Renvoie le statut d'une commande à partir de son identifiant (ex: ORD-123)."""
    try:
        conn = sqlite3.connect('boutiquetech.db')
        cursor = conn.cursor()
        cursor.execute("SELECT status, delivery_date FROM orders WHERE id = ?", (order_id.upper(),))
        result = cursor.fetchone()
        conn.close()

        if result:
            status, date = result
            return f"Commande {order_id} : {status} Date prévue : {date}."
        else:
            return f"Désolé, la commande {order_id} est introuvable dans notre base de données."
    except Exception as e:
        return f"Erreur lors de la vérification de la commande : {str(e)}"

# --- INITIALISATION FASTAPI & RAG ---
app = FastAPI(title="GenAItext API Pro")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

print("⏳ Initialisation du RAG et du LLM...")
embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")
vectorstore = Chroma(persist_directory="chroma_db", embedding_function=embeddings)

# CORRECTION 1 : Seuil baissé à 0.15 (tolérant pour les reformulations)
retriever = vectorstore.as_retriever(
    search_type="similarity_score_threshold", 
    search_kwargs={"score_threshold": 0.15, "k": 3}
)

llm = ChatGroq(model="openai/gpt-oss-20b", temperature=0.0) # 0.0 pour éviter la créativité
llm_with_tools = llm.bind_tools([get_order_status])

template = """Tu es l'assistant de support client officiel de la boutique BoutiqueTech.
Ta mission est d'aider les clients en répondant à leurs questions de manière précise, concise et factuelle.

RÈGLES DE SÉCURITÉ ET DE COMPORTEMENT (TRÈS STRICTES) :
1. INTERDICTION DE GÉNÉRER DU TEXTE : Tu n'es pas un rédacteur. Tu ne dois JAMAIS résumer un document, reformuler un texte, traduire, ou réécrire un contenu.
2. RÉPONSES AUX TÂCHES INTERDITES : Si le client te demande de résumer, de réécrire, de traduire ou de générer un texte (ex: "Résume le PDF", "Écris une lettre"), tu dois répondre exactement : "Je suis un assistant de support. Je ne peux pas résumer ou réécrire des documents. Je peux uniquement répondre à des questions précises sur le contenu. Par exemple : 'Quel est le montant de la facture ?'"
3. RÉPONSES AUX QUESTIONS HORS-SUJET : Si la question n'a aucun rapport avec BoutiqueTech (maths, culture générale, etc.), réponds : "Je suis désolé, je suis programmé uniquement pour répondre aux questions concernant la boutique BoutiqueTech."
4. RÉPONSES BASÉES SUR LE CONTEXTE : Tu dois répondre en te basant sur le Contexte ou le PDF fourni. Si l'information n'y est pas, dis : "Je n'ai pas cette information dans ma base de données. Veuillez contacter notre support à contact@boutiquetech.fr."

Contexte (FAQ BoutiqueTech) :
{context}

Document PDF uploadé (si présent) :
{pdf_context}

Historique :
{chat_history}

Question spécifique du client : {question}

Ta réponse (courte et précise) :"""
prompt = ChatPromptTemplate.from_template(template)

def format_docs(docs):
    if not docs:
        return "Aucun document pertinent trouvé."
    return "\n\n".join(doc.page_content for doc in docs)

# --- MODÈLES DE DONNÉES ---
class LoginRequest(BaseModel):
    username: str
    password: str

class ChatRequest(BaseModel):
    message: str

class FeedbackRequest(BaseModel):
    question: str
    message_text: str
    is_positive: bool

# --- ROUTES API ---

@app.post("/token")
async def login(request: LoginRequest):
    if request.username == "admin" and request.password == "password":
        expire = datetime.utcnow() + timedelta(hours=2)
        token = jwt.encode({"sub": request.username, "exp": expire}, SECRET_KEY, algorithm=ALGORITHM)
        return {"access_token": token, "token_type": "bearer"}
    raise HTTPException(status_code=401, detail="Identifiants incorrects")

@app.post("/upload")
async def upload_pdf(file: UploadFile = File(...), user: str = Depends(verify_token)):
    if not file.filename.endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Seuls les fichiers PDF sont autorisés.")
    
    try:
        content = await file.read()
        reader = PdfReader(io.BytesIO(content))
        
        text = ""
        for page in reader.pages:
            extracted = page.extract_text()
            if extracted:
                text += extracted + "\n"
            
        user_pdf_context[user] = text
        return {"message": "Fichier uploadé avec succès", "filename": file.filename}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur : {str(e)}")

@app.post("/chat")
async def chat_endpoint(request: ChatRequest, user: str = Depends(verify_token)):
    history = get_chat_history(user)
    # On vérifie si un PDF est réellement chargé
    has_pdf = user in user_pdf_context and bool(user_pdf_context[user])
    pdf_text = user_pdf_context.get(user, "") if has_pdf else "Aucun document PDF fourni."
    
    history_str = "\n".join([f"{'Client' if isinstance(m, HumanMessage) else 'Assistant'}: {m.content}" for m in history[-6:]])

    docs = retriever.invoke(request.message)
    context = format_docs(docs)

    messages = prompt.format_messages(
        context=context, 
        question=request.message, 
        chat_history=history_str if history_str else "Aucun historique.",
        pdf_context=pdf_text
    )
    
    ai_msg = llm_with_tools.invoke(messages)

    if ai_msg.tool_calls:
        tool_call = ai_msg.tool_calls[0]
        tool_result = get_order_status.invoke(tool_call["args"])
        messages.append(ai_msg)
        messages.append(ToolMessage(content=str(tool_result), tool_call_id=tool_call["id"]))
        
        async def generate_tool():
            full_response = ""
            async for chunk in llm_with_tools.astream(messages):
                if chunk.content:
                    full_response += chunk.content
                    yield chunk.content
            
            sources = ["Base de données SQL (commandes)"]
            yield "\n\n|||SOURCES|||" + json.dumps(sources)

            history.append(HumanMessage(content=request.message))
            history.append(AIMessage(content=full_response))
            session_store[user] = history

        return StreamingResponse(generate_tool(), media_type="text/event-stream")
    
    async def generate_rag():
        full_response = ""
        async for chunk in llm.astream(messages):
            if chunk.content:
                full_response += chunk.content
                yield chunk.content
        
        sources = []
        
        # CORRECTION 2 : On n'affiche les sources que si l'IA n'a pas fait de refus
        is_rejection = (
            "Je n'ai pas cette information" in full_response or 
            "programmé uniquement" in full_response or 
            "Je suis un assistant de support" in full_response
        )

        if not is_rejection:
            # Si un PDF est chargé, on l'ajoute toujours
            if has_pdf:
                sources.append("Document PDF uploadé")
            
            # Si le RAG a trouvé des documents, on les ajoute TOUJOURS (même sans PDF)
            if docs:
                rag_sources = list(set([os.path.basename(doc.metadata.get('source', 'inconnu')) for doc in docs]))
                sources.extend(rag_sources)
                
            # On nettoie les doublons
            sources = list(set(sources))
            
        yield "\n\n|||SOURCES|||" + json.dumps(sources)

        history.append(HumanMessage(content=request.message))
        history.append(AIMessage(content=full_response))
        session_store[user] = history
            
    return StreamingResponse(generate_rag(), media_type="text/event-stream")

@app.post("/feedback")
async def feedback_endpoint(request: FeedbackRequest, user: str = Depends(verify_token)):
    feedback_data = {
        "user": user,
        "question": request.question,
        "message": request.message_text,
        "is_positive": request.is_positive,
        "timestamp": datetime.now().isoformat()
    }
    
    file_path = "feedback.json"
    data = []
    if os.path.exists(file_path):
        with open(file_path, "r", encoding="utf-8") as f:
            try: data = json.load(f)
            except: pass
                
    data.append(feedback_data)
    
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=4)
        
    return {"status": "success", "message": "Merci pour votre retour !"}

@app.get("/admin/stats")
async def get_admin_stats(user: str = Depends(verify_token)):
    file_path = "feedback.json"
    if not os.path.exists(file_path):
        return {"total": 0, "positive": 0, "negative": 0, "top_questions": []}
    
    with open(file_path, "r", encoding="utf-8") as f:
        try: data = json.load(f)
        except: data = []
        
    total = len(data)
    positive = sum(1 for item in data if item.get("is_positive"))
    negative = total - positive
    
    questions = [item.get("question", "Inconnue") for item in data]
    top_questions = [{"question": q, "count": c} for q, c in Counter(questions).most_common(5)]
    
    return {
        "total": total,
        "positive": positive,
        "negative": negative,
        "top_questions": top_questions
    }