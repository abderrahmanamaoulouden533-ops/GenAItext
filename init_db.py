import sqlite3

# Connexion à la base de données (le fichier sera créé s'il n'existe pas)
conn = sqlite3.connect('boutiquetech.db')
cursor = conn.cursor()

# Création de la table
cursor.execute('''
CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    customer TEXT,
    status TEXT,
    delivery_date TEXT
)
''')

# Insertion de fausses données (pour la démo)
orders_data = [
    ("ORD-123", "Abderrahman", "En cours de livraison. Colis confié à Colissimo.", "Demain avant 13h"),
    ("ORD-456", "Ahmed", "En attente de paiement.", "Dès réception du paiement"),
    ("ORD-789", "Sophie", "Livré.", "Hier à 14h30")
]

# On vide la table avant d'insérer (pour éviter les doublons si on relance le script)
cursor.execute('DELETE FROM orders')
cursor.executemany('INSERT INTO orders VALUES (?, ?, ?, ?)', orders_data)

conn.commit()
conn.close()
print("✅ Base de données SQLite 'boutiquetech.db' créée avec succès !")