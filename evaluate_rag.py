from ragas import evaluate
from ragas.metrics import faithfulness, answer_relevancy, context_precision
from datasets import Dataset
from langchain_groq import ChatGroq
from langchain_huggingface import HuggingFaceEmbeddings
from dotenv import load_dotenv
import os

load_dotenv()

# On dit a RAGAS d'utiliser GROQ au lieu d'OpenAI
llm = ChatGroq(model="openai/gpt-oss-20b", temperature=0.0)
embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")

data = {
    "question": ["Quels sont les horaires du service client ?", "Quels sont les frais de port pour la Belgique ?", "Quelle est la politique de retour ?"],
    "answer": ["Le service client est ouvert du lundi au vendredi de 9h ? 18h, et le samedi de 10h ? 13h.", "Les frais de port pour la Belgique sont de 7,99 euros pour les commandes de moins de 75 euros, et gratuits au-del?.", "Vous disposez de 30 jours pour retourner un article non utilis? dans son emballage d'origine."],
    "contexts": [["# Horaires et Contact - BoutiqueTech. Le service client est joignable du lundi au vendredi : 9h00 - 18h00, le samedi : 10h00 - 13h00."], ["# Politique de Livraison. Pour la Belgique et le Luxembourg : Commande inferieure a 75 euros : 7,99 euros, Commande superieure ou egale a 75 euros : GRATUIT."], ["# Politique de Retour. Le client dispose de 30 jours calendaires a compter de la date de reception pour retourner un article."]],
    "ground_truth": ["Du lundi au vendredi de 9h a 18h, samedi de 10h a 13h.", "7,99 euros en dessous de 75 euros, gratuit au-dessus.", "30 jours pour retourner un article."]
}

dataset = Dataset.from_dict(data)
print("Calcul des metriques RAGAS avec Groq en cours (cela peut prendre 1 minute)...")

# On passe le LLM et les embeddings a evaluate()
result = evaluate(
    dataset, 
    metrics=[faithfulness, answer_relevancy, context_precision],
    llm=llm,
    embeddings=embeddings
)
print("\n=== RESULTATS DE L'EVALUATION RAGAS ===")
print(result)
