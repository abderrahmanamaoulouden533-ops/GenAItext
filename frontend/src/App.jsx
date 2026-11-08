import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import './App.css';

function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError("");
    try {
      const res = await fetch("http://127.0.0.1:8000/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      if (!res.ok) throw new Error("Identifiants incorrects");
      const data = await res.json();
      setToken(data.access_token);
      localStorage.setItem("token", data.access_token);
      setMessages([{ text: "Bonjour ! Je suis l'assistant virtuel de BoutiqueTech. Comment puis-je vous aider ?", sender: "bot" }]);
    } catch (err) {
      setLoginError(err.message);
    }
  };

  const handleLogout = () => {
    setToken(null);
    localStorage.removeItem("token");
    setMessages([]);
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage = input;
    setMessages((prev) => [...prev, { text: userMessage, sender: "user" }]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("http://127.0.0.1:8000/chat", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ message: userMessage }),
      });

      if (!response.ok) throw new Error("Erreur API");

      // Ajouter un message bot vide qui va se remplir avec le streaming
      setMessages((prev) => [...prev, { text: "", sender: "bot" }]);

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let botResponse = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value, { stream: true });
        botResponse += chunk;
        
        // Mettre à jour le dernier message (celui du bot) en temps réel
        setMessages((prev) => {
          const newMessages = [...prev];
          if (newMessages.length > 0) {
            newMessages[newMessages.length - 1].text = botResponse;
          }
          return newMessages;
        });
      }
    } catch (error) {
      // Gestion de l'erreur : on supprime la bulle vide et on affiche le message d'erreur
      setMessages((prev) => {
        const newMsgs = [...prev];
        // Si le dernier message est un bot vide, on le supprime
        if (newMsgs.length > 0 && newMsgs[newMsgs.length - 1].sender === 'bot' && newMsgs[newMsgs.length - 1].text === "") {
            newMsgs.pop();
        }
        return [...newMsgs, { text: "❌ Erreur de connexion. Vérifiez que l'API FastAPI est bien lancée.", sender: "bot" }];
      });
    } finally {
      setIsLoading(false);
    }
  };

  // --- VUE CONNEXION ---
  if (!token) {
    return (
      <div className="app-container">
        <div className="login-window">
          <h2>🔒 Connexion BoutiqueTech</h2>
          <p className="subtitle">Démo : admin / password</p>
          {loginError && <p className="error-msg">{loginError}</p>}
          <form onSubmit={handleLogin}>
            <input type="text" placeholder="Utilisateur" value={username} onChange={(e) => setUsername(e.target.value)} />
            <input type="password" placeholder="Mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="submit">Se connecter</button>
          </form>
        </div>
      </div>
    );
  }

  // --- VUE CHATBOT ---
  return (
    <div className="app-container">
      <div className="chat-window">
        <header className="chat-header">
          <div className="header-info">
            <div className="avatar">🤖</div>
            <div>
              <h2>Assistant BoutiqueTech</h2>
              <p>Connecté (Sécurisé JWT)</p>
            </div>
          </div>
          <button onClick={handleLogout} className="logout-btn">Déconnexion</button>
        </header>

        <div className="chat-body">
          {messages.map((msg, index) => (
            <div key={index} className={`message-row ${msg.sender}`}>
              {msg.sender === 'bot' && <div className="avatar-small">🤖</div>}
              <div className="message-bubble">
                {msg.sender === 'bot' ? (
                  <ReactMarkdown>{msg.text}</ReactMarkdown>
                ) : (
                  msg.text
                )}
              </div>
            </div>
          ))}
          
          {isLoading && messages[messages.length - 1]?.sender !== 'bot' && (
             <div className="message-row bot">
               <div className="avatar-small">🤖</div>
               <div className="message-bubble typing">L'assistant réfléchit...</div>
             </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <form className="chat-footer" onSubmit={sendMessage}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Posez votre question..."
            disabled={isLoading}
          />
          <button type="submit" disabled={isLoading}>Envoyer</button>
        </form>
      </div>
    </div>
  );
}

export default App;