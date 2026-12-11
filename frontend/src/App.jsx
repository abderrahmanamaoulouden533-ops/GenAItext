import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from 'recharts';
import { Menu, Plus, MessageSquare, X } from 'lucide-react';
import './App.css';

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const DEFAULT_MESSAGE = { text: "Bonjour ! Je suis l'assistant virtuel de BoutiqueTech. Comment puis-je vous aider ?", sender: "bot" };

function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [isDarkMode, setIsDarkMode] = useState(localStorage.getItem("theme") === "dark");
  
  // --- GESTION DES SESSIONS (SIDEBAR) ---
  const [sessions, setSessions] = useState(() => {
    const saved = localStorage.getItem("chat_sessions");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.length > 0) return parsed;
      } catch (e) {}
    }
    return [{ id: Date.now(), title: "Nouvelle conversation", messages: [DEFAULT_MESSAGE] }];
  });
  const [activeSessionId, setActiveSessionId] = useState(sessions[0]?.id);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];
  const messages = activeSession ? activeSession.messages : [];
  
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [pdfName, setPdfName] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const messagesEndRef = useRef(null);

  const [showDashboard, setShowDashboard] = useState(false);
  const [stats, setStats] = useState(null);
  const [escalated, setEscalated] = useState(false);

  useEffect(() => {
    localStorage.setItem("chat_sessions", JSON.stringify(sessions));
    localStorage.setItem("theme", isDarkMode ? "dark" : "light");
    document.body.className = isDarkMode ? "dark-mode" : "light-mode";
  }, [sessions, isDarkMode]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  // --- CORRECTIF : S'assure que la session active existe toujours ---
  const updateCurrentSession = (newMessages) => {
    setSessions(prev => {
      const sessionExists = prev.some(s => s.id === activeSessionId);
      const targetId = sessionExists ? activeSessionId : prev[0]?.id;
      
      return prev.map(s => {
        if (s.id === targetId) {
          let title = s.title;
          if (s.title === "Nouvelle conversation") {
            const firstUserMsg = newMessages.find(m => m.sender === 'user');
            if (firstUserMsg) title = firstUserMsg.text.substring(0, 30) + "...";
          }
          return { ...s, title, messages: newMessages };
        }
        return s;
      });
    });
  };

  // --- FONCTIONS DE LA SIDEBAR ---
  const createNewChat = () => {
    const newSession = { id: Date.now(), title: "Nouvelle conversation", messages: [DEFAULT_MESSAGE] };
    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
    setEscalated(false);
    setPdfName(null);
  };

  const speakText = (text) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text.replace(/[*#]/g, ''));
      utterance.lang = 'fr-FR';
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleEscalate = async () => {
    if (escalated) return;
    const conversation = messages.map(m => `${m.sender}: ${m.text}`).join('\n');
    try {
      await fetch(API_URL + "/escalate", {
        method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}`, "ngrok-skip-browser-warning": "true" },
        body: JSON.stringify({ conversation })
      });
      setEscalated(true);
      updateCurrentSession([...messages, { text: "🆘 **Ticket ouvert.** Un agent humain va prendre le relais.", sender: "bot" }]);
    } catch (e) { alert("Erreur d'escalade."); }
  };

  const startListening = () => {
    if (!('webkitSpeechRecognition' in window)) return alert("Utilisez Chrome.");
    const rec = new window.webkitSpeechRecognition(); rec.lang = 'fr-FR';
    rec.onstart = () => setIsListening(true); rec.onend = () => setIsListening(false);
    rec.onresult = (e) => setInput(e.results[0][0].transcript);
    rec.start();
  };

  const handleLogin = async (e) => {
    e.preventDefault(); setLoginError("");
    try {
      const res = await fetch(API_URL + "/token", {
        method: "POST", headers: { "Content-Type": "application/json", "ngrok-skip-browser-warning": "true" },
        body: JSON.stringify({ username, password })
      });
      if (!res.ok) throw new Error("Identifiants incorrects");
      const data = await res.json();
      setToken(data.access_token);
      localStorage.setItem("token", data.access_token);
      
      // CORRECTIF : S'assurer que l'activeSessionId est valide après le login
      if (!sessions.some(s => s.id === activeSessionId)) {
        setActiveSessionId(sessions[0].id);
      }
    } catch (err) { setLoginError(err.message); }
  };

  const handleLogout = () => { 
    setToken(null); 
    localStorage.removeItem("token"); 
    localStorage.removeItem("chat_sessions"); 
    const newSession = { id: Date.now(), title: "Nouvelle conversation", messages: [DEFAULT_MESSAGE] };
    setSessions([newSession]); 
    setActiveSessionId(newSession.id); // CORRECTIF : Reset ID à la déconnexion
  };
  
  const toggleTheme = () => setIsDarkMode(!isDarkMode);
  
  const fetchStats = async () => {
    try {
      const res = await fetch(API_URL + "/admin/stats", { headers: { "Authorization": `Bearer ${token}`, "ngrok-skip-browser-warning": "true" } });
      if (res.ok) {
        setStats(await res.json()); setShowDashboard(true);
      } else {
        alert("Erreur stats. Vérifiez votre connexion.");
      }
    } catch (e) { alert("Erreur stats."); }
  };

  const handleFeedback = async (text, isPos, index) => { 
    const newMsgs = [...messages]; newMsgs[index].feedback = isPos; updateCurrentSession(newMsgs);
    const q = messages[index-1]?.text || "Inconnue";
    await fetch(API_URL + "/feedback", {
      method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}`, "ngrok-skip-browser-warning": "true" },
      body: JSON.stringify({ question: q, message_text: text, is_positive: isPos })
    });
  };

  const handleFileUpload = async (e) => { 
    const file = e.target.files[0]; if (!file) return;
    const formData = new FormData(); formData.append("file", file);
    setIsLoading(true);
    try {
      const res = await fetch(API_URL + "/upload", { method: "POST", headers: { "Authorization": `Bearer ${token}`, "ngrok-skip-browser-warning": "true" }, body: formData });
      if (res.ok) { 
        setPdfName(file.name); 
        updateCurrentSession([...messages, { text: `📄 Document "${file.name}" reçu.`, sender: "bot" }]); 
      } else {
        updateCurrentSession([...messages, { text: "❌ Erreur lors de l'upload du PDF.", sender: "bot" }]);
      }
    } catch (err) {
      updateCurrentSession([...messages, { text: "❌ Erreur réseau.", sender: "bot" }]);
    } finally {
      setIsLoading(false);
    }
  };

  const sendMessage = async (e, forcedMsg = null) => {
    if (e) e.preventDefault();
    const msg = forcedMsg || input;
    if (!msg.trim() || isLoading) return;
    
    // Ajoute la question de l'utilisateur
    const userMsgs = [...messages, { text: msg, sender: "user" }];
    updateCurrentSession(userMsgs);
    setInput(""); 
    setIsLoading(true);

    try {
      const response = await fetch(API_URL + "/chat", {
        method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}`, "ngrok-skip-browser-warning": "true" },
        body: JSON.stringify({ message: msg }),
      });

      // CORRECTIF : Gérer les erreurs 401/500
      if (!response.ok) {
        if (response.status === 401) throw new Error("Session expirée. Veuillez vous reconnecter.");
        throw new Error(`Erreur serveur (${response.status})`);
      }
      
      // Ajoute un message bot vide pour le streaming
      updateCurrentSession([...userMsgs, { text: "", sender: "bot", sources: [] }]);

      const reader = response.body.getReader(); 
      const decoder = new TextDecoder("utf-8"); 
      let botRes = "";
      
      while (true) {
        const { done, value } = await reader.read(); 
        if (done) break;
        botRes += decoder.decode(value, { stream: true });
        
        let dText = botRes, srcs = [];
        if (botRes.includes("|||SOURCES|||")) {
            const parts = botRes.split("|||SOURCES|||");
            dText = parts[0]; 
            try { srcs = JSON.parse(parts[1]); } catch(err) {}
        }
        
        // Met à jour en temps réel le message du bot
        const currentMsgs = [...userMsgs, { text: dText, sender: "bot", sources: srcs }];
        updateCurrentSession(currentMsgs);
      }
    } catch (error) { 
      updateCurrentSession([...userMsgs, { text: `❌ ${error.message}`, sender: "bot" }]); 
    } finally { 
      setIsLoading(false); 
    }
  };

  if (!token) { 
    return (
      <div className="app-container">
        <div className="login-window">
          <div className="login-header"><div className="avatar-large">🤖</div><h2>Bienvenue</h2></div>
          {loginError && <p className="error-msg">{loginError}</p>}
          <form onSubmit={handleLogin}>
            <div className="input-group"><input type="text" placeholder="admin" value={username} onChange={(e) => setUsername(e.target.value)} required /></div>
            <div className="input-group"><input type="password" placeholder="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
            <button type="submit" className="btn-primary">Se connecter</button>
          </form>
        </div>
      </div>
    ); 
  }

  if (showDashboard && stats) { 
    return (
      <div className="app-container">
        <div className="dashboard-window">
          <header className="chat-header glass-header" style={{ borderBottom: 'none' }}>
            <div className="header-left"><h2>📊 Dashboard</h2></div>
            <button onClick={() => setShowDashboard(false)} className="btn-secondary">Retour</button>
          </header>
          <div className="dashboard-body-modern">
            <div className="stats-grid">
              <div className="bento-card stat-card-modern"><div className="stat-icon">📈</div><div className="stat-info"><h3>Total Avis</h3><p>{stats.total}</p></div></div>
              <div className="bento-card stat-card-modern"><div className="stat-icon" style={{ color: '#ef4444' }}>🆘</div><div className="stat-info"><h3>Tickets Ouverts</h3><p>{stats.tickets}</p></div></div>
              <div className="bento-card stat-card-modern"><div className="stat-icon" style={{ color: '#10b981' }}>😊</div><div className="stat-info"><h3>Satisfaction</h3><p>{stats.total > 0 ? Math.round((stats.positive / stats.total) * 100) : 0}%</p></div></div>
            </div>
            <div className="charts-grid">
              <div className="bento-card chart-card">
                <h3 className="chart-title-modern">Avis</h3>
                <div className="chart-wrapper">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={[{ name: 'Utile', value: stats.positive }, { name: 'Inutile', value: stats.negative }]} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value" stroke="none">
                        {[{ name: 'Utile', value: stats.positive }, { name: 'Inutile', value: stats.negative }].map((entry, index) => (<Cell key={`cell-${index}`} fill={['#10b981', '#ef4444'][index % 2]} />))}
                      </Pie>
                      <RechartsTooltip contentStyle={{ borderRadius: '12px', border: 'none', backgroundColor: isDarkMode ? '#1e293b' : '#fff' }} />
                      <Legend verticalAlign="bottom" height={36} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="bento-card chart-card">
                <h3 className="chart-title-modern">Top Requêtes</h3>
                <div className="chart-wrapper">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.top_questions} layout="vertical" margin={{ top: 10, right: 30, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={isDarkMode ? '#334155' : '#e2e8f0'} />
                      <XAxis type="number" allowDecimals={false} stroke={isDarkMode ? '#94a3b8' : '#64748b'} />
                      <YAxis dataKey="question" type="category" width={150} tick={{ fontSize: 11 }} tickFormatter={(v) => v.length > 20 ? v.substring(0, 20) + '...' : v} />
                      <RechartsTooltip cursor={{ fill: 'transparent' }} contentStyle={{ borderRadius: '12px', border: 'none', backgroundColor: isDarkMode ? '#1e293b' : '#fff' }} />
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
    <div className="app-layout">
      {/* SIDEBAR */}
      <div className={`sidebar ${isSidebarOpen ? 'open' : 'closed'}`}>
        <div className="sidebar-header">
          <button className="icon-btn" onClick={() => setIsSidebarOpen(!isSidebarOpen)}><X size={20} /></button>
          <button className="new-chat-btn" onClick={createNewChat}><Plus size={18} /> Nouveau chat</button>
        </div>
        <div className="sidebar-history">
          {sessions.map(session => (
            <div key={session.id} className={`history-item ${session.id === activeSessionId ? 'active' : ''}`} onClick={() => setActiveSessionId(session.id)}>
              <MessageSquare size={16} />
              <span>{session.title}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ZONE PRINCIPALE */}
      <div className="app-container main-content">
        <div className="chat-window">
          <header className="chat-header glass-header">
            <div className="header-info">
              <button className="icon-btn sidebar-toggle" onClick={() => setIsSidebarOpen(!isSidebarOpen)}><Menu size={20} /></button>
              <div className="avatar-small">🤖</div>
              <div><h2>BoutiqueTech AI</h2><p className="status-indicator"><span className="dot"></span> En ligne</p></div>
            </div>
            <div className="header-actions">
              <button onClick={handleEscalate} className="icon-btn" title="Contacter un humain" style={{ color: escalated ? '#10b981' : '#ef4444' }}>{escalated ? '✅' : '🆘'}</button>
              <button onClick={fetchStats} className="icon-btn" title="Dashboard"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg></button>
              <button onClick={toggleTheme} className="icon-btn">{isDarkMode ? '☀️' : '🌙'}</button>
              <button onClick={handleLogout} className="icon-btn logout-icon">🚪</button>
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
                          <div className="sources-container">{msg.sources.map((src, i) => (<span key={i} className="source-tag">📚 {src}</span>))}</div>
                        )}
                        {msg.text && (
                            <div className="feedback-container">
                                <button className="feedback-btn" title="Écouter" onClick={() => speakText(msg.text)}>🔊</button>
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
            {isLoading && <div className="message-row bot"><div className="avatar-small bubble-avatar">🤖</div><div className="message-content"><div className="message-bubble typing"><span></span><span></span><span></span></div></div></div>}
            <div ref={messagesEndRef} />
          </div>

          {messages.length === 1 && (
            <div className="suggestions-container">
              <button onClick={() => sendMessage(null, "Quel est le délai de livraison ?")}>Délai de livraison</button>
              <button onClick={() => sendMessage(null, "Où est la commande ORD-123 ?")}>Suivre ma commande</button>
              <button onClick={() => sendMessage(null, "What is the price of the Casque Audio X3 ?")}>Test English</button>
            </div>
          )}

          <div className="chat-footer-wrapper">
            <form className="chat-footer" onSubmit={sendMessage}>
              <input type="file" id="pdf-upload" accept=".pdf" style={{ display: 'none' }} onChange={handleFileUpload} />
              <label htmlFor="pdf-upload" className="action-btn"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"></path></svg></label>
              <button type="button" className={`action-btn ${isListening ? 'listening' : ''}`} onClick={startListening}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="22"></line></svg></button>
              <input type="text" className="chat-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder={isListening ? "Écoute..." : "Posez votre question..."} disabled={isLoading || isListening} />
              <button type="submit" className="send-btn" disabled={isLoading || isListening || !input.trim()}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg></button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;