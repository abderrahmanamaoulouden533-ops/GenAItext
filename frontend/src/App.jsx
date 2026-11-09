import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import './App.css';

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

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

  // ÉTATS POUR LE DASHBOARD
  const [showDashboard, setShowDashboard] = useState(false);
  const [stats, setStats] = useState(null);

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
      const res = await fetch(API_URL + "/token", {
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
    setShowDashboard(false);
  };

  const clearChat = () => {
    setMessages([{ text: "Nouvelle conversation. Comment puis-je vous aider ?", sender: "bot" }]);
  };

  const toggleTheme = () => setIsDarkMode(!isDarkMode);

  const exportConversation = () => {
    let text = "\uFEFF"; 
    text += "Conversation avec l'Assistant BoutiqueTech\n";
    text += "=========================================\n\n";
    messages.forEach(msg => {
      const cleanText = msg.text.replace(/\*\*/g, '').replace(/\*/g, '');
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

  const fetchStats = async () => {
    try {
      const res = await fetch(API_URL + "/admin/stats", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      const data = await res.json();
      setStats(data);
      setShowDashboard(true);
    } catch (e) { alert("Erreur de chargement des statistiques"); }
  };

  const handleFeedback = async (messageText, isPositive, messageIndex) => {
    // Trouver la question de l'utilisateur associée à ce message du bot
    let userQuestion = "Question inconnue";
    for (let i = messageIndex - 1; i >= 0; i--) {
        if (messages[i].sender === 'user') {
            userQuestion = messages[i].text;
            break;
        }
    }

    setMessages(prev => {
        const newMsgs = [...prev];
        newMsgs[messageIndex].feedback = isPositive;
        return newMsgs;
    });

    try {
      await fetch(API_URL + "/feedback", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ question: userQuestion, message_text: messageText, is_positive: isPositive }),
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
      const response = await fetch(API_URL + "/chat", {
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
        return [...newMsgs, { text: "❌ Erreur de connexion.", sender: "bot" }];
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

  // --- VUE DASHBOARD ADMIN ---
  if (showDashboard && stats) {
    const pieData = [
      { name: '👍 Utile', value: stats.positive },
      { name: '👎 Inutile', value: stats.negative },
    ];
    const COLORS = ['#22c55e', '#ef4444'];

    return (
      <div className="app-container">
        <div className="chat-window dashboard-window">
          <header className="chat-header" style={{ backgroundColor: '#1e293b' }}>
            <h2>📊 Tableau de Bord Administrateur</h2>
            <button onClick={() => setShowDashboard(false)} className="logout-btn">Retour au Chat</button>
          </header>
          
          <div className="chat-body dashboard-body">
            <div className="stats-row">
              <div className="stat-card">
                <h3>Total Avis</h3>
                <p>{stats.total}</p>
              </div>
              <div className="stat-card">
                <h3>Satisfaction</h3>
                <p>{stats.total > 0 ? Math.round((stats.positive / stats.total) * 100) : 0}%</p>
              </div>
            </div>

            <h3 className="chart-title">Répartition des votes</h3>
            <div className="chart-container">
              <PieChart width={300} height={250}>
                <Pie data={pieData} cx="50%" cy="50%" outerRadius={80} fill="#8884d8" dataKey="value" label>
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip />
                <Legend />
              </PieChart>
            </div>

            <h3 className="chart-title">Top 5 des questions posées</h3>
            <div className="chart-container">
              <BarChart width={400} height={200} data={stats.top_questions} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis dataKey="question" type="category" width={150} tick={{fontSize: 10}} />
                <RechartsTooltip />
                <Bar dataKey="count" fill="#3b82f6" />
              </BarChart>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- VUE CHATBOT NORMALE ---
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
            <button onClick={fetchStats} className="icon-btn" title="Dashboard Admin">📊</button>
            <button onClick={exportConversation} className="icon-btn" title="Télécharger">💾</button>
            <button onClick={toggleTheme} className="icon-btn" title="Thème">{isDarkMode ? '☀️' : '🌙'}</button>
            <button onClick={clearChat} className="icon-btn" title="Nouveau">➕</button>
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
                            <button className={`feedback-btn ${msg.feedback === true ? 'active' : ''}`} onClick={() => handleFeedback(msg.text, true, index)}>👍</button>
                            <button className={`feedback-btn ${msg.feedback === false ? 'active' : ''}`} onClick={() => handleFeedback(msg.text, false, index)}>👎</button>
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