import os
from dotenv import load_dotenv
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langchain_groq import ChatGroq
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser

# 1. Charger les variables d'environnement (votre clé GROQ_API_KEY)
load_dotenv()

print("⏳ Chargement du Chatbot GenAItext (GPT-OSS via Groq)...")

# 2. Charger la base vectorielle (RAG)
embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")
vectorstore = Chroma(persist_directory="chroma_db", embedding_function=embeddings)
retriever = vectorstore.as_retriever(search_kwargs={"k": 3})

# 3. Charger le LLM (Groq) - Modèle openai/gpt-oss-20b
llm = ChatGroq(
    model="openai/gpt-oss-20b",
    temperature=0.3,
    max_tokens=500
)

# 4. Créer le Prompt système (RAG)
template = """Tu es un assistant client virtuel très poli pour la boutique en ligne BoutiqueTech.
Réponds à la question du client en utilisant UNIQUEMENT les informations du contexte ci-dessous.
Si tu ne trouves pas la réponse dans le contexte, dis poliment : "Je n'ai pas cette information dans ma base de données. Veuillez contacter notre support à contact@boutiquetech.fr."

Contexte :
{context}

Question du client : {question}

Ta réponse :"""
prompt = ChatPromptTemplate.from_template(template)

# 5. Fonction pour formater les documents récupérés
def format_docs(docs):
    return "\n\n".join(doc.page_content for doc in docs)

# 6. Créer la chaîne de traitement
rag_chain = (
    {"context": retriever | format_docs, "question": RunnablePassthrough()}
    | prompt
    | llm
    | StrOutputParser()
)

# 7. Lancer l'interface de discussion
if __name__ == "__main__":
    print("✅ Chatbot prêt ! Posez vos questions (Tapez 'quit' pour quitter)\n")
    print("-" * 50)
    
    while True:
        question = input("Vous : ")
        if question.lower() in ["quit", "exit", "q"]:
            break
            
        print("⏳ Recherche...")
        try:
            response = rag_chain.invoke(question)
            print(f"Chatbot : {response}")
            print("-" * 50)
        except Exception as e:
            print(f"\n❌ Erreur : {e}\n")