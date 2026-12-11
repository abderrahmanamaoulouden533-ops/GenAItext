import os
import io
import json
import sqlite3
from collections import Counter

from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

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
        raise HTTPException(status_code=401, detail="Token invalide ou expirÃ©")

# --- MEMOIRE CONVERSATIONNELLE & PDF ---
session_store = {}
user_pdf_context = {}

def get_chat_history(user_id: str):
    if user_id not in session_store:
        session_store[user_id] = []
    return session_store[user_id]

# --- OUTILS SQL (FUNCTION CALLING) ---
@tool
def get_order_status(order_id: str) -> str:
    """OBLIGATOIRE pour toute question sur une commande (ex: ORD-107). Renvoie le statut et le suivi."""
    conn = sqlite3.connect('boutiquetech.db')
    cursor = conn.cursor()
    cursor.execute("SELECT status, tracking_number FROM orders WHERE id = ?", (order_id.upper(),))
    result = cursor.fetchone()
    conn.close()
    return f"Commande {order_id} : {result[0]}, Suivi : {result[1]}." if result else "Commande introuvable."

@tool
def get_customer_info(email: str) -> str:
    """OBLIGATOIRE pour toute question sur un client via son email (ex: points de fidÃ©litÃ©, adresse)."""
    conn = sqlite3.connect('boutiquetech.db')
    cursor = conn.cursor()
    cursor.execute("SELECT name, address, loyalty_points FROM clients WHERE email = ?", (email.lower(),))
    result = cursor.fetchone()
    conn.close()
    if result:
        return f"Client : {result[0]}, Adresse : {result[1]}, Points de fidÃ©litÃ© : {result[2]}."
    return "Client introuvable."

@tool
def get_product_stock(product_name: str) -> str:
    """OBLIGATOIRE pour toute question sur le stock ou le prix d'un produit (ex: Clavier RGB)."""
    conn = sqlite3.connect('boutiquetech.db')
    cursor = conn.cursor()
    # CORRECTIF : Recherche mot par mot pour Ãªtre plus souple
    words = product_name.split()
    query = "SELECT stock, price, name FROM products WHERE " + " AND ".join(["name LIKE ?"] * len(words))
    params = [f"%{word}%" for word in words]

    cursor.execute(query, params)
    result = cursor.fetchone()
    conn.close()
    if result:
        return f"Produit : {result[2]}, Stock : {result[0]}, Prix : {result[1]} â‚¬."
    return "Produit introuvable."

@tool
def get_return_status(return_id: str) -> str:
    """OBLIGATOIRE pour toute question sur un retour (ex: RET-005)."""
    conn = sqlite3.connect('boutiquetech.db')
    cursor = conn.cursor()
    cursor.execute("SELECT status, refund_method FROM returns WHERE return_id = ?", (return_id.upper(),))
    result = cursor.fetchone()
    conn.close()
    return f"Retour {return_id} : {result[0]}, Remboursement via {result[1]}." if result else "Retour introuvable."

# --- INITIALISATION ---
app = FastAPI(title="GenAItext API Pro v2")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
vectorstore = Chroma(persist_directory="chroma_db", embedding_function=embeddings)

# CORRECTIF PRINCIPAL : suppression du score_threshold trop strict (0.15).
# Les distances L2 de paraphrase-multilingual-MiniLM-L12-v2 sont ~1.1-1.4, ce qui donne un relevance_score
# de ~0.15 -> tout Ã©tait rejetÃ©. On utilise similarity pur, k=3, et c'est le LLM
# qui filtre la pertinence via son prompt systÃ¨me (pattern RAG standard).
retriever = vectorstore.as_retriever(search_type="similarity", search_kwargs={"k": 8})

llm = ChatGroq(model="openai/gpt-oss-20b", temperature=0.0)
llm_with_tools = llm.bind_tools([get_order_status, get_customer_info, get_product_stock, get_return_status])

# PROMPT ULTRA-DIRECTIF (Avec gestion du PDF)
template = """Tu es un agent de support client pour BoutiqueTech.

RÃˆGLES ABSOLUES (PrioritÃ© 1) :
1. OUTILS SQL : Si le client demande une commande, un client, un produit ou un retour -> Utilise les outils SQL.
2. PDF : Si un PDF est fourni, tu peux rÃ©pondre aux questions qui concernent UNIQUEMENT le contenu du PDF (ex: "montant de la facture"). Si la question est gÃ©nÃ©rale (ex: dÃ©lai de livraison), tu dois IGNORER le PDF et utiliser le Contexte (FAQ).
3. INTERDICTION DE RÃ‰SUMER : Si on te demande de rÃ©sumer, de rÃ©Ã©crire ou de traduire, rÃ©ponds EXACTEMENT : "Je suis un assistant de support. Je ne peux pas rÃ©sumer ou rÃ©Ã©crire des documents. Je peux uniquement rÃ©pondre Ã  des questions prÃ©cises sur le contenu. Par exemple : 'Quel est le montant de la facture ?'"
4. HORS-SUJET : Si la question n'a aucun rapport avec la boutique (maths, culture gÃ©nÃ©rale), rÃ©ponds EXACTEMENT : "Je suis dÃ©solÃ©, je suis programmÃ© uniquement pour rÃ©pondre aux questions concernant la boutique BoutiqueTech."
5. DÃ‰TECTION DE LANGUE : RÃ©ponds dans la langue de la question.

Contexte (FAQ) : {context}
Document PDF : {pdf_context}
Historique : {chat_history}
Question : {question}

RÃ©ponse :"""
prompt = ChatPromptTemplate.from_template(template)

def format_docs(docs):
    return "\n\n".join(doc.page_content for doc in docs) if docs else "Aucun document."

# --- MODÃˆLES ---
class LoginRequest(BaseModel):
    username: str
    password: str

class ChatRequest(BaseModel):
    message: str

class FeedbackRequest(BaseModel):
    question: str
    message_text: str
    is_positive: bool

class EscalateRequest(BaseModel):
    conversation: str

# --- ROUTES ---

@app.post("/token")
async def login(request: LoginRequest):
    if request.username == "admin" and request.password == "password":
        expire = datetime.utcnow() + timedelta(hours=2)
        token = jwt.encode({"sub": request.username, "exp": expire}, SECRET_KEY, algorithm=ALGORITHM)
        return {"access_token": token, "token_type": "bearer"}
    raise HTTPException(status_code=401, detail="Identifiants incorrects")

@app.post("/upload")
async def upload_pdf(file: UploadFile = File(...), user: str = Depends(verify_token)):
    try:
        content = await file.read()
        reader = PdfReader(io.BytesIO(content))
        text = "".join([page.extract_text() + "\n" for page in reader.pages if page.extract_text()])
        user_pdf_context[user] = text
        return {"message": "OK", "filename": file.filename}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/chat")
# @limiter.limit("10/minute")
async def chat_endpoint(request: ChatRequest, user: str = Depends(verify_token)):
    history = get_chat_history(user)
    has_pdf = user in user_pdf_context and bool(user_pdf_context[user])
    pdf_text = user_pdf_context.get(user, "") if has_pdf else "Aucun PDF."

    history_str = "\n".join([f"{'Client' if isinstance(m, HumanMessage) else 'Assistant'}: {m.content}" for m in history[-6:]])

    docs = retriever.invoke(request.message)
    context = format_docs(docs)

    messages = prompt.format_messages(context=context, question=request.message, chat_history=history_str, pdf_context=pdf_text)
    ai_msg = llm_with_tools.invoke(messages)

    # --- CAS 1 : L'IA UTILISE UN OUTIL SQL ---
    if ai_msg.tool_calls:
        tool_call = ai_msg.tool_calls[0]
        tool_name = tool_call["name"]

        if tool_name == "get_order_status":
            tool_result = get_order_status.invoke(tool_call["args"])
        elif tool_name == "get_customer_info":
            tool_result = get_customer_info.invoke(tool_call["args"])
        elif tool_name == "get_product_stock":
            tool_result = get_product_stock.invoke(tool_call["args"])
        elif tool_name == "get_return_status":
            tool_result = get_return_status.invoke(tool_call["args"])

        messages.append(ai_msg)
        messages.append(ToolMessage(content=str(tool_result), tool_call_id=tool_call["id"]))

        async def generate_tool():
            full_response = ""
            async for chunk in llm_with_tools.astream(messages):
                if chunk.content:
                    full_response += chunk.content
                    yield chunk.content
            yield "\n\n|||SOURCES|||" + json.dumps(["Base de données SQL"], ensure_ascii=False)
            history.append(HumanMessage(content=request.message))
            history.append(AIMessage(content=full_response))
            session_store[user] = history

        return StreamingResponse(generate_tool(), media_type="text/event-stream")

    # --- CAS 2 : L'IA UTILISE LE RAG (FAQ) OU LE PDF ---
    async def generate_rag():
        full_response = ""
        async for chunk in llm.astream(messages):
            if chunk.content:
                full_response += chunk.content
                yield chunk.content

        sources = []
        lower_res = full_response.lower()
        # CORRECTIF : on retire "je suis un assistant" et "dÃ©solÃ©" qui apparaissent
        # aussi dans des rÃ©ponses valides et vidaient les sources Ã  tort.
        is_refusal = any(phrase in lower_res for phrase in [
            "pas cette information",
            "je ne dispose pas",
            "programmÃ© uniquement pour rÃ©pondre",
            "je ne peux pas rÃ©sumer",
            "ne peux pas rÃ©Ã©crire",
        ])

        if not is_refusal:
            if has_pdf and ("facture" in lower_res or "montant" in lower_res or "client" in lower_res):
                sources.append("Document PDF uploadé")
            else:
                if has_pdf:
                    sources.append("Document PDF uploadé")
                if docs:
                    sources.extend(list(set([os.path.basename(doc.metadata.get('source', '?')) for doc in docs])))

        yield "\n\n|||SOURCES|||" + json.dumps(list(set(sources)))
        history.append(HumanMessage(content=request.message))
        history.append(AIMessage(content=full_response))
        session_store[user] = history

    return StreamingResponse(generate_rag(), media_type="text/event-stream")

@app.post("/escalate")
async def escalate_endpoint(request: EscalateRequest, user: str = Depends(verify_token)):
    ticket = {"user": user, "conversation": request.conversation, "date": datetime.now().isoformat()}
    file_path = "tickets.json"
    data = []
    if os.path.exists(file_path):
        with open(file_path, "r", encoding="utf-8") as f:
            try: data = json.load(f)
            except: pass
    data.append(ticket)
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=4)
    return {"status": "success"}

@app.post("/feedback")
async def feedback_endpoint(request: FeedbackRequest, user: str = Depends(verify_token)):
    file_path = "feedback.json"
    data = []
    if os.path.exists(file_path):
        with open(file_path, "r", encoding="utf-8") as f:
            try: data = json.load(f)
            except: pass
    data.append({"user": user, "question": request.question, "is_positive": request.is_positive, "date": datetime.now().isoformat()})
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=4)
    return {"status": "success"}

@app.get("/admin/stats")
async def get_admin_stats(user: str = Depends(verify_token)):
    f_path = "feedback.json"
    if not os.path.exists(f_path): return {"total": 0, "positive": 0, "negative": 0, "top_questions": [], "tickets": 0}
    with open(f_path, "r", encoding="utf-8") as f:
        try: data = json.load(f)
        except: data = []
    total = len(data)
    pos = sum(1 for item in data if item.get("is_positive"))
    top_q = [{"question": q, "count": c} for q, c in Counter([item.get("question") for item in data]).most_common(5)]

    t_count = 0
    if os.path.exists("tickets.json"):
        with open("tickets.json", "r") as f:
            try: t_count = len(json.load(f))
            except: pass

    return {"total": total, "positive": pos, "negative": total - pos, "top_questions": top_q, "tickets": t_count}
