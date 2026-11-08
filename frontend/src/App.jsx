import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import './App.css';

function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [isDarkMode, setIsDarkMode] = useState(localStorage.getItem("theme") === "dark");
  const [messages, setMessages] = useState(() => {
    const saved = localStorage.getItem("chat_history");
    return saved ? JSON.parse(saved) : [];
  });
  
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    localStorage.setItem("chat_history", JSON.stringify(messages));
    localStorage.setItem("theme", isDarkMode ? "dark" : "light");
    document.body.className = isDarkMode ? "dark-mode" : "light-mode";
  }, [messages, isDarkMode]);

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
      if (messages.length === 0) {
        setMessages([{ text: "Bonjour ! Je suis l'assistant virtuel de BoutiqueTech. Comment puis-je vous aider ?", sender: "bot" }]);
      }
    } catch (err) {
      setLoginError(err.message);
    }
  };

  const handleLogout = () => {
    setToken(null);
    localStorage.removeItem("token");
    localStorage.removeItem("chat_history");
    setMessages([]);
  };

  const clearChat = () => {
    setMessages([{ text: "Nouvelle conversation. Comment puis-je vous aider ?", sender: "bot" }]);
  };

  const toggleTheme = () => setIsDarkMode(!isDarkMode);

  // Correction des accents UTF-8 (BOM) pour l'export
  const exportConversation = () => {
    let text = "\uFEFF"; 
    text += "Conversation avec l'Assistant BoutiqueTech\n";
    text += "=========================================\n\n";
    messages.forEach(msg => {
      const cleanText = msg.text.replace(/\*\*/g, '').replace(/\*/g, ''); // Nettoyage du Markdown
      text += `${msg.sender === 'user' ? 'Vous' : 'Assistant'} : ${cleanText}\n\n`;
    });
    
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "conversation_boutiquetech.txt";
    link.click();
    URL.revokeObjectURL(url);
  };

  // Envoi du Feedback au Backend
  const handleFeedback = async (messageText, isPositive, messageIndex) => {
    setMessages(prev => {
        const newMsgs = [...prev];
        newMsgs[messageIndex].feedback = isPositive;
        return newMsgs;
    });

    try {
      await fetch("http://127.0.0.1:8000/feedback", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ message_text: messageText, is_positive: isPositive }),
      });
    } catch (error) {
      console.error("Erreur lors de l'envoi du feedback", error);
    }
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
      setMessages((prev) => [...prev, { text: "", sender: "bot", sources: [] }]);

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let botResponse = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value, { stream: true });
        botResponse += chunk;
        
        let displayText = botResponse;
        let sources = [];
        
        if (botResponse.includes("|||SOURCES|||")) {
            const parts = botResponse.split("|||SOURCES|||");
            displayText = parts[0];
            try { sources = JSON.parse(parts[1]); } catch(e) {}
        }

        setMessages((prev) => {
          const newMessages = [...prev];
          if (newMessages.length > 0) {
            newMessages[newMessages.length - 1].text = displayText;
            newMessages[newMessages.length - 1].sources = sources;
          }
          return newMessages;
        });
      }
    } catch (error) {
      setMessages((prev) => {
        const newMsgs = [...prev];
        if (newMsgs.length > 0 && newMsgs[newMsgs.length - 1].text === "") newMsgs.pop();
        return [...newMsgs, { text: "❌ Erreur de connexion. Vérifiez que l'API est lancée.", sender: "bot" }];
      });
    } finally {
      setIsLoading(false);
    }
  };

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

  return (
    <div className="app-container">
      <div className="chat-window">
        <header className="chat-header">
          <div className="header-info">
            <div className="avatar">🤖</div>
            <div>
              <h2>BoutiqueTech</h2>
              <p>IA Connectée (JWT)</p>
            </div>
          </div>
          <div className="header-actions">
            <button onClick={exportConversation} className="icon-btn" title="Télécharger la conversation">💾</button>
            <button onClick={toggleTheme} className="icon-btn" title="Changer de thème">{isDarkMode ? '☀️' : '🌙'}</button>
            <button onClick={clearChat} className="icon-btn" title="Nouvelle conversation">➕</button>
            <button onClick={handleLogout} className="logout-btn">Quitter</button>
          </div>
        </header>

        <div className="chat-body">
          {messages.map((msg, index) => (
            <div key={index} className={`message-row ${msg.sender}`}>
              {msg.sender === 'bot' && <div className="avatar-small">🤖</div>}
              <div className="message-bubble">
                {msg.sender === 'bot' ? (
                  <>
                    <ReactMarkdown>{msg.text}</ReactMarkdown>
                    
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="sources-container">
                        📚 Sources : {msg.sources.map((src, i) => (
                          <span key={i} className="source-tag">{src}</span>
                        ))}
                      </div>
                    )}

                    {msg.text && (
                        <div className="feedback-container">
                            <button 
                                className={`feedback-btn ${msg.feedback === true ? 'active' : ''}`}
                                onClick={() => handleFeedback(msg.text, true, index)}
                                title="Réponse utile"
                            >👍</button>
                            <button 
                                className={`feedback-btn ${msg.feedback === false ? 'active' : ''}`}
                                onClick={() => handleFeedback(msg.text, false, index)}
                                title="Réponse inutile"
                            >👎</button>
                        </div>
                    )}
                  </>
                ) : ( msg.text )}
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
          <input type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Posez votre question..." disabled={isLoading} />
          <button type="submit" disabled={isLoading}>Envoyer</button>
        </form>
      </div>
    </div>
  );
}

export default App;