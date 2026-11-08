from datasets import load_dataset
import os
import json

print("⏳ Téléchargement du dataset MFAQ (Français)...")

dataset = load_dataset("clips/mfaq", "fr", split="train")
print(f"✅ Dataset téléchargé : {len(dataset)} lignes")

os.makedirs("data/faq", exist_ok=True)

output_path = "data/faq/mfaq_fr.json"
dataset.to_json(output_path)
print(f"✅ Fichier sauvegardé ici : {output_path}")

print("\n📄 Exemple de données :")
print(json.dumps(dataset[0], indent=2, ensure_ascii=False))