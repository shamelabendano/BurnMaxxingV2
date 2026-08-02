import React, { useState, useEffect } from 'react';
import plusUltraLogo from './assets/plus_ultra_logo.svg';
import chestIcon from './assets/chest_icon.svg';

// Backend API Base URL
const API_BASE = 'https://burnaxxing-backend.vercel.app/api';

function App() {
  const [screen, setScreen] = useState('register'); // 'register', 'login', 'select_template', 'home', 'profile'
  const [currentUser, setCurrentUser] = useState(null);
  const [networkError, setNetworkError] = useState(false);

  const apiFetch = async (url, options = {}) => {
    try {
      const res = await fetch(url, options);
      setNetworkError(false);
      return res;
    } catch (err) {
      setNetworkError(true);
      throw err;
    }
  };
  
  // Registration Form
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regError, setRegError] = useState('');

  // Login Form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Workout Session Data
  const [session, setSession] = useState(null);
  const [logs, setLogs] = useState([]);
  const [focusedLogId, setFocusedLogId] = useState(null);
  const [timerSeconds, setTimerSeconds] = useState(0); // Starts at 0:00:00 and counts up
  const [globalUnit, setGlobalUnit] = useState('kg'); // Global weight unit toggle ('kg' or 'lbs')

  // User Custom Routines list
  const [userRoutines, setUserRoutines] = useState([]);
  const [newRoutineName, setNewRoutineName] = useState('');

  // Modal State for CRUD
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState('add'); // 'add', 'edit'
  const [selectedLog, setSelectedLog] = useState(null);
  
  // Modal Fields
  const [exerciseName, setExerciseName] = useState('');
  const [weight, setWeight] = useState('');
  const [unit, setUnit] = useState('kg');
  const [gripStyle, setGripStyle] = useState('');

  // Auto-login if user exists in localStorage
  useEffect(() => {
    const savedUser = localStorage.getItem('gym_user');
    if (savedUser) {
      const parsed = JSON.parse(savedUser);
      setCurrentUser(parsed);
      setScreen('select_template');
    }
  }, []);

  // Fetch active session when user logs in
  useEffect(() => {
    if (currentUser) {
      fetchActiveSession();
    }
  }, [currentUser]);

  // Fetch user routines list when on selector screen
  useEffect(() => {
    if (currentUser && screen === 'select_template') {
      fetchUserRoutines();
    }
  }, [currentUser, screen]);

  // Live Timer Count Up
  useEffect(() => {
    let interval = null;
    if (screen === 'home' && session) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [screen, session]);

  const formatTimer = (totalSeconds) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const fetchActiveSession = async () => {
    try {
      const res = await apiFetch(`${API_BASE}/workout/active?user_id=${currentUser.id}`);
      if (res.ok) {
        const data = await res.json();
        if (data.active === false) {
          setSession(null);
          setLogs([]);
          setScreen('select_template');
        } else {
          setSession(data);
          setLogs(data.logs || []);
          setScreen('home');
          
          const incomplete = data.logs.find(l => !l.is_completed);
          if (incomplete) {
            setFocusedLogId(incomplete.id);
          } else if (data.logs.length > 0) {
            setFocusedLogId(data.logs[data.logs.length - 1].id);
          }
        }
      }
    } catch (err) {
      console.error("Error fetching session:", err);
    }
  };

  const fetchUserRoutines = async () => {
    try {
      const res = await apiFetch(`${API_BASE}/workout/routines?user_id=${currentUser.id}`);
      if (res.ok) {
        const data = await res.json();
        setUserRoutines(data);
      }
    } catch (err) {
      console.error("Error fetching user routines:", err);
    }
  };

  const handleStartWorkout = async (templateName) => {
    const title = templateName || newRoutineName;
    if (!title) return;

    try {
      const res = await apiFetch(`${API_BASE}/workout/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: currentUser.id, template: title }),
      });
      if (res.ok) {
        const data = await res.json();
        setSession(data);
        setLogs(data.logs || []);
        setTimerSeconds(0); // reset elapsed timer to zero
        setNewRoutineName('');
        setScreen('home');
        
        const incomplete = data.logs.find(l => !l.is_completed);
        if (incomplete) {
          setFocusedLogId(incomplete.id);
        } else if (data.logs.length > 0) {
          setFocusedLogId(data.logs[0].id);
        }
      }
    } catch (err) {
      console.error("Error starting session:", err);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setRegError('');
    try {
      const res = await apiFetch(`${API_BASE}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: regName, email: regEmail, password: regPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        setCurrentUser(data.user);
        localStorage.setItem('gym_user', JSON.stringify(data.user));
        setScreen('select_template');
      } else {
        setRegError(data.error || 'Registration failed');
      }
    } catch (err) {
      setRegError('Network error. Is Flask server running?');
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await apiFetch(`${API_BASE}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        setCurrentUser(data.user);
        localStorage.setItem('gym_user', JSON.stringify(data.user));
        
        const activeRes = await apiFetch(`${API_BASE}/workout/active?user_id=${data.user.id}`);
        if (activeRes.ok) {
          const sessionData = await activeRes.json();
          if (sessionData.active === false) {
            setSession(null);
            setLogs([]);
            setScreen('select_template');
          } else {
            setSession(sessionData);
            setLogs(sessionData.logs || []);
            setScreen('home');
          }
        }
      } else {
        setLoginError(data.error || 'Login failed');
      }
    } catch (err) {
      setLoginError('Network error. Is Flask server running?');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('gym_user');
    setCurrentUser(null);
    setSession(null);
    setLogs([]);
    setUserRoutines([]);
    setScreen('login');
  };

  // CRUD Actions
  const toggleCompleteLog = async (log) => {
    // 1. Optimistic Update: toggle locally immediately
    const originalLogs = [...logs];
    const targetStatus = !log.is_completed;
    
    setLogs(logs.map(l => l.id === log.id ? { ...l, is_completed: targetStatus } : l));

    try {
      const res = await apiFetch(`${API_BASE}/workout/logs/${log.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_completed: targetStatus }),
      });
      if (res.ok) {
        const updated = await res.json();
        // Sync with any extra backend changes (like order_index or updated timestamps if any)
        setLogs(prev => prev.map(l => l.id === log.id ? updated : l));
      } else {
        // Rollback
        setLogs(originalLogs);
      }
    } catch (err) {
      console.error("Error updating status:", err);
      // Rollback
      setLogs(originalLogs);
    }
  };

  const openAddModal = () => {
    setModalMode('add');
    setExerciseName('');
    setWeight('');
    setUnit('kg');
    setGripStyle('');
    setShowModal(true);
  };

  const openEditModal = (log) => {
    setModalMode('edit');
    setSelectedLog(log);
    setExerciseName(log.exercise_name);
    setWeight(log.weight);
    setUnit(log.unit);
    setGripStyle(log.grip_style);
    setShowModal(true);
  };

  const handleSaveLog = async (e) => {
    e.preventDefault();
    if (!exerciseName || !weight) return;

    try {
      if (modalMode === 'add') {
        const res = await apiFetch(`${API_BASE}/workout/logs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            session_id: session.id,
            exercise_name: exerciseName,
            weight: parseFloat(weight),
            unit: unit,
            grip_style: gripStyle,
            is_completed: false
          }),
        });
        if (res.ok) {
          const newLog = await res.json();
          setLogs([...logs, newLog]);
          setFocusedLogId(newLog.id);
        }
      } else {
        const res = await apiFetch(`${API_BASE}/workout/logs/${selectedLog.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            exercise_name: exerciseName,
            weight: parseFloat(weight),
            unit: unit,
            grip_style: gripStyle
          }),
        });
        if (res.ok) {
          const updated = await res.json();
          setLogs(logs.map(l => l.id === selectedLog.id ? updated : l));
        }
      }
      setShowModal(false);
    } catch (err) {
      console.error("Error saving log:", err);
    }
  };

  const handleDeleteLog = async (logId) => {
    if (!confirm("Delete this lift?")) return;
    try {
      const res = await apiFetch(`${API_BASE}/workout/logs/${logId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setLogs(logs.filter(l => l.id !== logId));
        if (focusedLogId === logId) {
          setFocusedLogId(null);
        }
      }
    } catch (err) {
      console.error("Error deleting log:", err);
    }
  };

  const handleResetSession = async () => {
    if (!confirm("Reset and choose a different workout template?")) return;
    try {
      const res = await apiFetch(`${API_BASE}/workout/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: currentUser.id })
      });
      if (res.ok) {
        setSession(null);
        setLogs([]);
        setScreen('select_template');
      }
    } catch (err) {
      console.error("Error resetting session:", err);
    }
  };

  const handleFinishWorkout = async () => {
    if (!confirm("Are you finished with this workout? This will save your session logs to history.")) return;
    try {
      const res = await apiFetch(`${API_BASE}/workout/session/${session.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          is_completed: true,
          duration: formatTimer(timerSeconds)
        })
      });
      if (res.ok) {
        setSession(null);
        setLogs([]);
        setTimerSeconds(0);
        setScreen('select_template');
      }
    } catch (err) {
      console.error("Error finishing workout session:", err);
    }
  };

  // Increment Gym Day Number on Click (CRUD Update)
  const handleIncrementGymDay = async () => {
    if (!session) return;
    const originalSession = { ...session };
    const nextDay = (session.gym_day_num || 0) + 1;
    
    // Optimistic Update
    setSession({ ...session, gym_day_num: nextDay });

    try {
      const res = await apiFetch(`${API_BASE}/workout/session/${session.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gym_day_num: nextDay })
      });
      if (res.ok) {
        const updated = await res.json();
        setSession(updated);
      } else {
        setSession(originalSession);
      }
    } catch (err) {
      console.error("Error updating gym day count:", err);
      setSession(originalSession);
    }
  };

  // Decrement Gym Day Number on Click (CRUD Update)
  const handleDecrementGymDay = async (e) => {
    e.stopPropagation();
    if (!session) return;
    const originalSession = { ...session };
    const prevDay = Math.max(1, (session.gym_day_num || 1) - 1);
    
    // Optimistic Update
    setSession({ ...session, gym_day_num: prevDay });

    try {
      const res = await apiFetch(`${API_BASE}/workout/session/${session.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gym_day_num: prevDay })
      });
      if (res.ok) {
        const updated = await res.json();
        setSession(updated);
      } else {
        setSession(originalSession);
      }
    } catch (err) {
      console.error("Error updating gym day count:", err);
      setSession(originalSession);
    }
  };

  // Dynamic weight conversion helper
  const displayWeight = (weight, unit) => {
    if (globalUnit === unit) return `${weight} ${unit}`;
    if (globalUnit === 'kg' && unit === 'lbs') {
      return `${Math.round(weight * 0.45359237)} kg`;
    }
    if (globalUnit === 'lbs' && unit === 'kg') {
      return `${Math.round(weight / 0.45359237)} lbs`;
    }
    return `${weight} ${unit}`;
  };

  // Aggregation logic matching the playbook: "One record type is the single source of truth"
  const calculateTotalWeight = () => {
    const totalInKg = logs
      .filter(log => log.is_completed)
      .reduce((sum, log) => {
        let wt = log.weight;
        if (log.unit === 'lbs') {
          wt = wt * 0.45359237;
        }
        return sum + wt;
      }, 0);

    if (globalUnit === 'kg') {
      return Math.round(totalInKg);
    } else {
      return Math.round(totalInKg / 0.45359237);
    }
  };

  const totalWeightDisplay = calculateTotalWeight();

  // Helper to format workout session titles nicely
  const renderWorkoutTitle = () => {
    if (!session || !session.title) return { main: 'CUSTOM', sub: 'WORKOUT' };
    const titleUpper = session.title.toUpperCase();
    const parts = titleUpper.split(' ');
    if (parts.length > 1) {
      return { main: parts[0], sub: parts.slice(1).join(' ') };
    }
    return { main: titleUpper, sub: '' };
  };

  const getWorkoutIconName = (title) => {
    if (!title) return 'chest_icon';
    const lowerTitle = title.toLowerCase();
    if (lowerTitle.includes('leg')) return 'legs';
    if (lowerTitle.includes('arm') || lowerTitle.includes('curl') || lowerTitle.includes('bicep') || lowerTitle.includes('tricep')) return 'arms';
    if (lowerTitle.includes('back')) return 'back';
    if (lowerTitle.includes('abs') || lowerTitle.includes('core')) return 'abs';
    if (lowerTitle.includes('chest') || lowerTitle.includes('bench')) return 'chest_icon';
    return 'chest_icon';
  };

  const getWorkoutIcon = (title) => {
    const iconName = getWorkoutIconName(title);
    try {
      // Primary check: look for SVG file in assets
      return new URL(`./assets/${iconName}.svg`, import.meta.url).href;
    } catch (e) {
      return chestIcon;
    }
  };

  const titleInfo = renderWorkoutTitle();

  return (
    <div className="app-container">
      {/* Network Error Banner */}
      {networkError && (
        <div className="network-error-banner">
          <div className="network-error-content">
            <span className="network-error-icon">⚠️</span>
            <div className="network-error-text">
              <strong>Server Unreachable</strong>
              <span>Is Flask server running on port 5000?</span>
            </div>
          </div>
          <button className="network-error-retry" onClick={() => {
            if (currentUser) {
              fetchActiveSession();
              fetchUserRoutines();
            } else {
              apiFetch(`${API_BASE}/workout/active?user_id=0`).catch(() => {});
            }
          }}>
            Retry
          </button>
        </div>
      )}

      <div className="screen-content">
        {screen === 'register' && (
          <div className="auth-screen">
            <div className="auth-header">
              <div className="logo-container">
                <img src={plusUltraLogo} alt="Plus Ultra Logo" />
              </div>
            </div>
            <div className="auth-body">
              <h1 className="auth-title">Create new<br />Account</h1>
              <div className="auth-subtitle" onClick={() => setScreen('login')}>
                Already Registered? <span>Log in here.</span>
              </div>
              
              <form onSubmit={handleRegister} style={{ width: '100%' }}>
                {regError && <div style={{ color: '#ff5252', fontSize: '12px', marginBottom: '10px', textAlign: 'center' }}>{regError}</div>}
                
                <div className="form-group">
                  <label>Name</label>
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="Jiara Martins"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Email</label>
                  <input 
                    type="email" 
                    className="form-input" 
                    placeholder="hello@reallygreatsite.com"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Password</label>
                  <input 
                    type="password" 
                    className="form-input" 
                    placeholder="******"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input type="checkbox" id="terms" required style={{ accentColor: 'var(--accent-color)' }} />
                  <label htmlFor="terms" style={{ textTransform: 'none', margin: 0, fontSize: '11px', color: 'var(--text-secondary)' }}>I agree to the Terms of Service & Privacy Policy</label>
                </div>

                <button type="submit" className="auth-btn">Sign up</button>
              </form>
            </div>
          </div>
        )}

        {screen === 'login' && (
          <div className="auth-screen">
            <div className="auth-header">
              <div className="logo-container">
                <img src={plusUltraLogo} alt="Plus Ultra Logo" />
              </div>
            </div>
            <div className="auth-body">
              <h1 className="auth-title">Welcome<br />Back</h1>
              <div className="auth-subtitle" onClick={() => setScreen('register')}>
                Don't have an account? <span>Register here.</span>
              </div>
              
              <form onSubmit={handleLogin} style={{ width: '100%' }}>
                {loginError && <div style={{ color: '#ff5252', fontSize: '12px', marginBottom: '10px', textAlign: 'center' }}>{loginError}</div>}
                
                <div className="form-group">
                  <label>Email</label>
                  <input 
                    type="email" 
                    className="form-input" 
                    placeholder="hello@reallygreatsite.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Password</label>
                  <input 
                    type="password" 
                    className="form-input" 
                    placeholder="******"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    required
                  />
                </div>

                <button type="submit" className="auth-btn">Log in</button>
              </form>
            </div>
          </div>
        )}

        {currentUser && (
          <>
            {screen === 'select_template' && (
              <div className="auth-screen">
                <div className="auth-header" style={{ height: '42%', minHeight: '260px' }}>
                  <div className="logo-container">
                    <img src={plusUltraLogo} alt="BurnMaxxing Logo" style={{ width: '280px' }} />
                  </div>
                </div>
                <div className="auth-body" style={{ padding: '16px 20px', overflowY: 'auto' }}>
                  <h2 className="auth-title" style={{ fontSize: '26px', marginBottom: '4px' }}>Choose Workout</h2>
                  <div className="auth-subtitle" style={{ marginBottom: '16px' }}>Create a blank routine or select a previous one:</div>
                  
                  {/* Routine Creator Form */}
                  <form 
                    onSubmit={(e) => { e.preventDefault(); handleStartWorkout(); }}
                    style={{ width: '100%', marginBottom: '24px' }}
                  >
                    <div className="form-group" style={{ marginBottom: '10px' }}>
                      <label style={{ fontSize: '10px' }}>Routine Name</label>
                      <input 
                        type="text" 
                        className="form-input" 
                        placeholder="e.g. Chest Day, Leg Day"
                        value={newRoutineName}
                        onChange={(e) => setNewRoutineName(e.target.value)}
                        required
                      />
                    </div>
                    <button type="submit" className="auth-btn" style={{ margin: 0, padding: '12px' }}>
                      ➕ Create Blank Workout
                    </button>
                  </form>

                  {/* List of custom previous routines */}
                  <div style={{ width: '100%' }}>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', marginBottom: '10px', color: 'var(--text-secondary)' }}>
                      Previous Routines
                    </label>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
                      {userRoutines.length === 0 ? (
                        <div style={{ fontSize: '13px', color: 'var(--text-secondary)', textAlign: 'center', padding: '10px', border: '1px dashed rgba(255,255,255,0.1)', borderRadius: '12px' }}>
                          No routines created yet. Create your first one above!
                        </div>
                      ) : (
                        userRoutines.map((routine, idx) => (
                          <button 
                            key={idx}
                            onClick={() => handleStartWorkout(routine.title)}
                            className="auth-btn" 
                            style={{ margin: 0, padding: '12px 16px', background: '#202022', border: '1px solid rgba(255,86,86,0.15)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderRadius: '12px' }}
                          >
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                              <span style={{ fontSize: '15px', fontWeight: '800', color: 'white', textTransform: 'uppercase', textAlign: 'left' }}>{routine.title}</span>
                              <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: '600', marginTop: '2px' }}>{routine.date}</span>
                            </div>
                            <span style={{ fontSize: '12px', color: 'var(--accent-color)', fontWeight: 'bold' }}>Start ➔</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {screen === 'home' && (
              <>
                {!session ? (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', textAlign: 'center', gap: '16px', padding: '40px 20px', minHeight: '600px' }}>
                    <div style={{ fontSize: '48px' }}>🏋️‍♂️</div>
                    <h2 style={{ fontFamily: 'var(--font-title)', fontWeight: '800', fontSize: '20px' }}>No Active Session</h2>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Start a routine or create a custom workout first to track your exercises.</p>
                    <button onClick={() => setScreen('select_template')} className="auth-btn" style={{ margin: 0, padding: '12px 24px', width: 'auto' }}>
                      Go to Routines
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Header section matching mockup */}
                    <div className="home-header">
                      <img 
                        src={getWorkoutIcon(session.title)} 
                        className="chest-icon" 
                        alt="Workout Icon"
                        onError={(e) => {
                          e.target.src = chestIcon;
                        }}
                      />
                      <div className="title-group">
                        <span className="subtitle">Time for...</span>
                        <h1 className="title" style={{ fontSize: '48px', lineHeight: '1.0', fontWeight: '900', letterSpacing: '-1.5px' }}>{titleInfo.main} <span style={{ color: 'var(--accent-color)' }}>{titleInfo.sub}</span></h1>
                      </div>
                    </div>

                    {/* List box card container */}
                    <div className="section-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                        <h2 style={{ textDecoration: 'underline', textUnderlineOffset: '4px', margin: 0 }}>What you need to lift</h2>
                        <div style={{ display: 'flex', gap: '4px', background: 'rgba(0,0,0,0.2)', padding: '2px', borderRadius: '8px' }}>
                          <button 
                            onClick={() => setGlobalUnit('kg')} 
                            style={{ border: 'none', background: globalUnit === 'kg' ? 'white' : 'transparent', color: globalUnit === 'kg' ? 'var(--accent-color)' : 'white', fontWeight: 'bold', padding: '4px 8px', borderRadius: '6px', cursor: 'pointer', fontSize: '10px' }}
                          >
                            KG
                          </button>
                          <button 
                            onClick={() => setGlobalUnit('lbs')} 
                            style={{ border: 'none', background: globalUnit === 'lbs' ? 'white' : 'transparent', color: globalUnit === 'lbs' ? 'var(--accent-color)' : 'white', fontWeight: 'bold', padding: '4px 8px', borderRadius: '6px', cursor: 'pointer', fontSize: '10px' }}
                          >
                            LBS
                          </button>
                        </div>
                      </div>
                      <div className="list-container">
                        {logs.length === 0 ? (
                          <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: '13px', textAlign: 'center', padding: '20px 10px' }}>
                            No lifts registered yet. Click "Add New Lift" below to populate your workout!
                          </div>
                        ) : (
                          logs.map((log) => {
                            const isFocused = focusedLogId === log.id;
                            return (
                              <div 
                                key={log.id} 
                                className={`exercise-item ${log.is_completed ? 'completed' : ''} ${isFocused ? 'focused' : ''}`}
                                onClick={() => setFocusedLogId(log.id)}
                              >
                                <div className="left-section">
                                  <div className="exercise-weight">
                                    {displayWeight(log.weight, log.unit)}
                                  </div>
                                  <div className="exercise-details">
                                    <span className="exercise-name">{log.exercise_name}</span>
                                    <span className="exercise-grip">{log.grip_style}</span>
                                  </div>
                                </div>
                                <div className="exercise-actions">
                                  <button className="crud-btn" onClick={(e) => { e.stopPropagation(); openEditModal(log); }}>
                                    ✏️
                                  </button>
                                  <button className="crud-btn delete" onClick={(e) => { e.stopPropagation(); handleDeleteLog(log.id); }}>
                                    🗑️
                                  </button>
                                  <button 
                                    className={`check-btn ${log.is_completed ? 'checked' : ''}`}
                                    onClick={(e) => { e.stopPropagation(); toggleCompleteLog(log); }}
                                  >
                                    {log.is_completed && (
                                      <svg viewBox="0 0 24 24">
                                        <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
                                      </svg>
                                    )}
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}

                        {/* Total weight card component */}
                        <div className="total-weight-card">
                          <div className="label">
                            Total weight
                            <span>Lifted for this session</span>
                          </div>
                          <div className="value">{totalWeightDisplay} {globalUnit}</div>
                        </div>
                      </div>
                    </div>

                    {/* Dashboard Cards Row */}
                    <div className="dashboard-grid">
                      <div className="info-card gym-day">
                        <span className="label">Gym day no.</span>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px' }}>
                          <button 
                            onClick={(e) => handleDecrementGymDay(e)}
                            style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: 'white', borderRadius: '50%', width: '26px', height: '26px', cursor: 'pointer', display: 'flex', justifyContent: 'center', alignItems: 'center', fontSize: '14px', fontWeight: 'bold' }}
                            title="Decrease gym day"
                          >
                            -
                          </button>
                          <span className="value" style={{ margin: '0 8px', fontSize: '32px' }}>{session?.gym_day_num || 1}th</span>
                          <button 
                            onClick={(e) => { e.stopPropagation(); handleIncrementGymDay(); }}
                            style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: 'white', borderRadius: '50%', width: '26px', height: '26px', cursor: 'pointer', display: 'flex', justifyContent: 'center', alignItems: 'center', fontSize: '14px', fontWeight: 'bold' }}
                            title="Increase gym day"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div className="info-card timer-card">
                        <svg viewBox="0 0 24 24">
                          <circle cx="12" cy="12" r="10" />
                          <polyline points="12 6 12 12 16 14" />
                        </svg>
                        <span className="timer-value">{formatTimer(timerSeconds)}</span>
                      </div>
                    </div>

                    {/* Motivation and reset controls */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div className="quote-card">
                        Keep it short,<br />Keep it intense.
                      </div>
                      
                       <button className="add-exercise-btn" onClick={openAddModal}>
                        ➕ Add New Lift (CRUD Create)
                      </button>

                      <button 
                        className="auth-btn" 
                        onClick={handleFinishWorkout}
                        style={{ backgroundColor: 'var(--green-check)', color: 'white', margin: '4px 0 0 0', padding: '14px', borderRadius: '12px', fontSize: '15px', fontWeight: '800' }}
                      >
                        🏆 Finish Workout
                      </button>

                      <button 
                        onClick={handleResetSession}
                        style={{ backgroundColor: 'transparent', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.4)', borderRadius: '12px', padding: '8px', cursor: 'pointer', fontSize: '11px', marginTop: '5px' }}
                      >
                        🔄 Switch Routine / Reset Session
                      </button>
                    </div>
                  </>
                )}
              </>
            )}

            {screen === 'profile' && (
              <div className="auth-screen" style={{ justifyContent: 'center' }}>
                <div className="auth-body" style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: '500px' }}>
                  <div style={{ width: '80px', height: '80px', borderRadius: '50%', backgroundColor: 'var(--accent-color)', display: 'flex', justifyContent: 'center', alignItems: 'center', fontSize: '32px', color: 'white', fontWeight: 'bold', marginBottom: '16px' }}>
                    {currentUser?.name ? currentUser.name[0].toUpperCase() : 'U'}
                  </div>
                  <h2 style={{ fontFamily: 'var(--font-title)', fontSize: '24px', fontWeight: '800', marginBottom: '6px' }}>{currentUser?.name}</h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '32px' }}>{currentUser?.email}</p>
                  
                  <button onClick={handleLogout} className="auth-btn" style={{ background: '#3a3a3c', width: '80%' }}>
                    Log Out
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Persistent Bottom navigation bar (only when logged in) */}
      {currentUser && (
        <div className="bottom-nav">
          <button 
            className={`nav-item ${screen === 'home' ? 'active' : ''}`}
            onClick={() => setScreen('home')}
          >
            <svg viewBox="0 0 24 24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>
            <span>Home</span>
          </button>
          
          <button 
            className={`nav-item plus-btn ${screen === 'select_template' ? 'active' : ''}`}
            onClick={() => setScreen('select_template')}
          >
            <svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>
          </button>
          
          <button 
            className={`nav-item ${screen === 'profile' ? 'active' : ''}`}
            onClick={() => setScreen('profile')}
          >
            <svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/></svg>
            <span>Profile</span>
          </button>
        </div>
      )}

      {/* CRUD Modal for Add/Edit Lift */}
      {showModal && (
        <div className="modal-overlay">
          <form onSubmit={handleSaveLog} className="modal-content">
            <h3>{modalMode === 'add' ? 'Add New Lift' : 'Edit Lift'}</h3>
            
            <div className="form-group" style={{ marginBottom: '8px' }}>
              <label style={{ fontSize: '9px' }}>Exercise Name</label>
              <input 
                type="text" 
                className="form-input" 
                placeholder="e.g. Bench Press"
                value={exerciseName}
                onChange={(e) => setExerciseName(e.target.value)}
                required 
              />
            </div>

            <div className="modal-row">
              <div className="form-group" style={{ marginBottom: '8px' }}>
                <label style={{ fontSize: '9px' }}>Weight</label>
                <input 
                  type="number" 
                  step="any"
                  className="form-input" 
                  placeholder="e.g. 225"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  required 
                />
              </div>
              <div className="form-group" style={{ marginBottom: '8px' }}>
                <label style={{ fontSize: '9px' }}>Unit</label>
                <select 
                  className="form-input" 
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  style={{ appearance: 'none' }}
                >
                  <option value="kg">kg</option>
                  <option value="lbs">lbs</option>
                </select>
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '8px' }}>
              <label style={{ fontSize: '9px' }}>Grip / Variation Style</label>
              <input 
                type="text" 
                className="form-input" 
                placeholder="e.g. Flat / Neutral"
                value={gripStyle}
                onChange={(e) => setGripStyle(e.target.value)}
              />
            </div>

            <div className="modal-buttons">
              <button type="button" className="btn-secondary" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default App;
