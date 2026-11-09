import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from 'recharts';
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
  const [pdfName, setPdfName] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const messagesEndRef = useRef(null);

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

  const startListening = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert("Votre navigateur ne supporte pas la reconnaissance vocale. Utilisez Google Chrome.");
      return;
    }
    
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'fr-FR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognition.start();
  };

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
    setPdfName(null);
  };

  const clearChat = () => {
    setMessages([{ text: "Nouvelle conversation. Comment puis-je vous aider ?", sender: "bot" }]);
    setPdfName(null);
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

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);

    try {
      setIsLoading(true);
      const res = await fetch(API_URL + "/upload", {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` },
        body: formData
      });
      
      if (!res.ok) throw new Error("Erreur lors de l'upload");
      
      setPdfName(file.name);
      setMessages(prev => [...prev, { text: `📄 J'ai bien reçu le document "${file.name}". Vous pouvez maintenant me poser des questions dessus !`, sender: "bot" }]);
    } catch (error) {
      alert("Erreur : " + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  const sendMessage = async (e, forcedMessage = null) => {
    if (e) e.preventDefault();
    const messageToSend = forcedMessage || input;
    if (!messageToSend.trim() || isLoading) return;

    setMessages((prev) => [...prev, { text: messageToSend, sender: "user" }]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch(API_URL + "/chat", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ message: messageToSend }),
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

  if (!token) {
    return (
      <div className="app-container">
        <div className="login-window">
          <div className="login-header">
            <div className="avatar-large">🤖</div>
            <h2>Bienvenue sur BoutiqueTech</h2>
            <p className="subtitle">Connectez-vous pour accéder à votre assistant.</p>
          </div>
          {loginError && <p className="error-msg">{loginError}</p>}
          <form onSubmit={handleLogin}>
            <div className="input-group">
              <input type="text" placeholder="Utilisateur (admin)" value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
            <div className="input-group">
              <input type="password" placeholder="Mot de passe (password)" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <button type="submit" className="btn-primary">Se connecter</button>
          </form>
        </div>
      </div>
    );
  }

  if (showDashboard && stats) {
    const pieData = [
      { name: 'Utile', value: stats.positive },
      { name: 'Inutile', value: stats.negative },
    ];
    const COLORS = ['#10b981', '#ef4444'];

    return (
      <div className="app-container">
        <div className="dashboard-window">
          <header className="chat-header glass-header" style={{ borderBottom: 'none' }}>
            <div className="header-left">
              <h2>📊 Analytics Dashboard</h2>
            </div>
            <button onClick={() => setShowDashboard(false)} className="btn-secondary">Retour au Chat</button>
          </header>
          
          <div className="dashboard-body-modern">
            <div className="stats-grid">
              <div className="bento-card stat-card-modern">
                <div className="stat-icon">📈</div>
                <div className="stat-info">
                  <h3>Total Feedbacks</h3>
                  <p>{stats.total}</p>
                </div>
              </div>
              <div className="bento-card stat-card-modern">
                <div className="stat-icon" style={{ color: '#10b981' }}>😊</div>
                <div className="stat-info">
                  <h3>Taux de Satisfaction</h3>
                  <p>{stats.total > 0 ? Math.round((stats.positive / stats.total) * 100) : 0}%</p>
                </div>
              </div>
            </div>

            <div className="charts-grid">
              <div className="bento-card chart-card">
                <h3 className="chart-title-modern">Répartition des avis</h3>
                <div className="chart-wrapper">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie 
                        data={pieData} 
                        cx="50%" 
                        cy="50%" 
                        innerRadius={70} 
                        outerRadius={100} 
                        paddingAngle={8} 
                        dataKey="value"
                        stroke="none"
                      >
                        {pieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <RechartsTooltip 
                        contentStyle={{ 
                          borderRadius: '12px', border: 'none', 
                          boxShadow: '0 10px 25px rgba(0,0,0,0.2)', 
                          backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
                          color: isDarkMode ? '#fff' : '#000'
                        }} 
                      />
                      <Legend verticalAlign="bottom" height={36} iconType="circle"/>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bento-card chart-card">
                <h3 className="chart-title-modern">Top 5 des requêtes</h3>
                <div className="chart-wrapper">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart 
                      data={stats.top_questions} 
                      layout="vertical" 
                      margin={{ top: 10, right: 30, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={isDarkMode ? '#334155' : '#e2e8f0'} vertical={false} />
                      <XAxis type="number" allowDecimals={false} stroke={isDarkMode ? '#94a3b8' : '#64748b'} axisLine={false} tickLine={false} />
                      <YAxis 
                        dataKey="question" 
                        type="category" 
                        width={150} 
                        tick={{ fontSize: 11, fill: isDarkMode ? '#cbd5e1' : '#334155' }} 
                        axisLine={false} 
                        tickLine={false}
                        tickFormatter={(value) => value.length > 22 ? value.substring(0, 22) + '...' : value} 
                      />
                      <RechartsTooltip 
                        cursor={{fill: isDarkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}} 
                        contentStyle={{ 
                          borderRadius: '12px', border: 'none', 
                          boxShadow: '0 10px 25px rgba(0,0,0,0.2)', 
                          backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
                          color: isDarkMode ? '#fff' : '#000'
                        }} 
                      />
                      <Bar dataKey="count" fill="#3b82f6" radius={[0, 6, 6, 0]} barSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <div className="chat-window">
        <header className="chat-header glass-header">
          <div className="header-info">
            <div className="avatar-small">🤖</div>
            <div>
              <h2>BoutiqueTech AI</h2>
              <p className="status-indicator"><span className="dot"></span> En ligne</p>
            </div>
          </div>
          <div className="header-actions">
            <button onClick={fetchStats} className="icon-btn" title="Dashboard Admin">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
            </button>
            <button onClick={exportConversation} className="icon-btn" title="Télécharger">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            </button>
            <button onClick={toggleTheme} className="icon-btn" title="Changer de thème">
              {isDarkMode ? 
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>
                : 
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
              }
            </button>
            <button onClick={clearChat} className="icon-btn" title="Nouvelle conversation">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            </button>
            <button onClick={handleLogout} className="icon-btn logout-icon" title="Se déconnecter">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
            </button>
          </div>
        </header>

        <div className="chat-body">
          {messages.map((msg, index) => (
            <div key={index} className={`message-row ${msg.sender}`}>
              {msg.sender === 'bot' && <div className="avatar-small bubble-avatar">🤖</div>}
              <div className="message-content">
                <div className="message-bubble">
                  {msg.sender === 'bot' ? (
                    <>
                      <ReactMarkdown>{msg.text}</ReactMarkdown>
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="sources-container">
                          {msg.sources.map((src, i) => (<span key={i} className="source-tag">📚 {src}</span>))}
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
            </div>
          ))}
          {isLoading && messages[messages.length - 1]?.sender !== 'bot' && (
             <div className="message-row bot">
               <div className="avatar-small bubble-avatar">🤖</div>
               <div className="message-content"><div className="message-bubble typing"><span></span><span></span><span></span></div></div>
             </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {messages.length === 1 && (
          <div className="suggestions-container">
            <button onClick={() => sendMessage(null, "Quel est le délai de livraison ?")}>Délai de livraison</button>
            <button onClick={() => sendMessage(null, "Où est la commande ORD-123 ?")}>Suivre ma commande</button>
            <button onClick={() => sendMessage(null, "Comment retourner un article ?")}>Retourner un article</button>
          </div>
        )}

        <div className="chat-footer-wrapper">
          <form className="chat-footer" onSubmit={sendMessage}>
            <input type="file" id="pdf-upload" accept=".pdf" style={{ display: 'none' }} onChange={handleFileUpload} />
            
            <label htmlFor="pdf-upload" className="action-btn attachment-btn" title="Uploader un PDF">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"></path></svg>
            </label>

            <button type="button" className={`action-btn mic-btn ${isListening ? 'listening' : ''}`} onClick={startListening} title="Entrée vocale">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" x1="12" y1="19" y2="22"></line></svg>
            </button>

            <input 
              type="text" 
              className="chat-input"
              value={input} 
              onChange={(e) => setInput(e.target.value)} 
              placeholder={isListening ? "Je vous écoute..." : (pdfName ? `Question sur ${pdfName}...` : "Posez votre question...")} 
              disabled={isLoading || isListening} 
            />
            
            <button type="submit" className="send-btn" disabled={isLoading || isListening || !input.trim()}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default App;