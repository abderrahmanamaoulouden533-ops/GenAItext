import pandas as pd

print("⏳ Chargement du fichier Parquet...")

# 1. Lire le fichier Parquet
df = pd.read_parquet("data/faq/mfaq-train.parquet")

print(f"✅ Fichier chargé : {df.shape[0]} lignes, {df.shape[1]} colonnes")
print(f"\n📋 Colonnes disponibles : {df.columns.tolist()}")

# 2. Afficher les 3 premières lignes
print("\n📄 Aperçu des 3 premières lignes :")
print(df.head(3))

# 3. Regarder la structure d'une ligne en détail
print("\n🔍 Structure détaillée de la première ligne :")
first_row = df.iloc[0]
for col in df.columns:
    print(f"\n--- Colonne '{col}' ---")
    print(first_row[col])