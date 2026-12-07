import sqlite3
import csv
import json
import os

print("⏳ Lancement du pipeline ETL (Extract, Transform, Load)...")

# 1. SÉCURITÉ : Supprime l'ancienne base pour repartir sur des bases saines
if os.path.exists('boutiquetech.db'):
    os.remove('boutiquetech.db')
    print("🗑️  Ancienne base de données supprimée.")

# 2. Connexion à la base SQLite (qui sera recréée)
conn = sqlite3.connect('boutiquetech.db')
cursor = conn.cursor()

# 3. CRÉATION DES TABLES
cursor.execute('''CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, client_email TEXT, date TEXT, amount REAL, status TEXT, tracking_number TEXT)''')

cursor.execute('''CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY, name TEXT, category TEXT, price REAL, stock INTEGER, supplier TEXT, rating REAL)''')

cursor.execute('''CREATE TABLE IF NOT EXISTS returns (
    return_id TEXT PRIMARY KEY, order_id TEXT, reason TEXT, status TEXT, date_requested TEXT, refund_method TEXT, amount REAL)''')

cursor.execute('''CREATE TABLE IF NOT EXISTS clients (
    email TEXT PRIMARY KEY, name TEXT, address TEXT, loyalty_points INTEGER)''')

print("✅ Tables créées (orders, products, returns, clients).")

# 4. IMPORTATION DES COMMANDES (CSV)
print("📦 Importation des commandes...")
try:
    with open('data/orders/orders.csv', 'r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        count = 0
        for row in reader:
            try:
                cursor.execute('''INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?)''', 
                               (row['id'], row['client_email'], row['date'], float(row['amount']), row['status'], row['tracking_number']))
                count += 1
            except sqlite3.IntegrityError:
                print(f"   ⚠️ Doublon ignoré pour la commande {row['id']}")
        print(f"   -> {count} commandes importées.")
except FileNotFoundError:
    print("   ❌ Erreur : Fichier data/orders/orders.csv introuvable.")

# 5. IMPORTATION DES PRODUITS (CSV)
print("🛍️  Importation des produits...")
try:
    with open('data/products/products.csv', 'r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        count = 0
        for row in reader:
            cursor.execute('''INSERT INTO products VALUES (?, ?, ?, ?, ?, ?, ?)''', 
                           (row['id'], row['name'], row['category'], float(row['price']), int(row['stock']), row['supplier'], float(row['rating'])))
            count += 1
        print(f"   -> {count} produits importés.")
except FileNotFoundError:
    print("   ❌ Erreur : Fichier data/products/products.csv introuvable.")

# 6. IMPORTATION DES RETOURS (JSON)
print("🔄 Importation des retours...")
try:
    with open('data/returns/returns.json', 'r', encoding='utf-8') as f:
        returns_data = json.load(f)
        count = 0
        for r in returns_data:
            cursor.execute('''INSERT INTO returns VALUES (?, ?, ?, ?, ?, ?, ?)''', 
                           (r['return_id'], r['order_id'], r['reason'], r['status'], r['date_requested'], r['refund_method'], float(r['amount'])))
            count += 1
        print(f"   -> {count} retours importés.")
except FileNotFoundError:
    print("   ❌ Erreur : Fichier data/returns/returns.json introuvable.")

# 7. IMPORTATION DES CLIENTS (Données en dur pour lier avec les emails)
print("👥 Importation des clients...")
clients_data = [
    ("abderrahman@email.com", "Abderrahman Amaoulouden", "12 Rue de Paris, 75000 Paris", 450),
    ("ahmed@email.com", "Ahmed Slimi", "8 Avenue de Lyon, 69000 Lyon", 120),
    ("sophie.m@email.com", "Sophie Martin", "45 Bd Victor Hugo, 06000 Nice", 850),
    ("client1@email.com", "Client Test 1", "1 Rue du Test, 75001 Paris", 10)
]
cursor.executemany('INSERT INTO clients VALUES (?, ?, ?, ?)', clients_data)
print(f"   -> {len(clients_data)} clients importés.")

# 8. VALIDATION ET FERMETURE
conn.commit()
conn.close()
print("\n✅ Pipeline ETL terminé avec succès ! La base de données 'boutiquetech.db' est prête.")