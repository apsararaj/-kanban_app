import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { initEcho } from './echo';

// Set up default Axios configuration
axios.defaults.baseURL = 'http://localhost:8000';

function App() {
  // App States
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('user')) || null);
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'dark');
  const [view, setView] = useState(token ? 'dashboard' : 'login');
  
  // Login States
  const [email, setEmail] = useState('user1@example.com');
  const [password, setPassword] = useState('password');
  const [authError, setAuthError] = useState('');
  
  // Dashboard States
  const [boards, setBoards] = useState([]);
  const [newBoardName, setNewBoardName] = useState('');
  const [dashboardLoading, setDashboardLoading] = useState(false);

  // Board States
  const [selectedBoardId, setSelectedBoardId] = useState(null);
  const [board, setBoard] = useState(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [usersList, setUsersList] = useState([]);
  const [presentUsers, setPresentUsers] = useState([]);
  
  // Card Creation (per column inputs)
  const [newCardTitles, setNewCardTitles] = useState({}); // { columnId: 'title' }
  const [activeCreatorColumn, setActiveCreatorColumn] = useState(null);
  
  // Column Creation
  const [newColumnName, setNewColumnName] = useState('');
  const [isCreatingColumn, setIsCreatingColumn] = useState(false);

  // Drag & Drop States
  const [draggedCard, setDraggedCard] = useState(null); // { id, sourceColumnId }
  const [dragOverColumnId, setDragOverColumnId] = useState(null);

  // Edit Side Panel States
  const [activeCard, setActiveCard] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editAssignee, setEditAssignee] = useState('');
  const [isSavingCard, setIsSavingCard] = useState(false);

  // Toast System
  const [toasts, setToasts] = useState([]);

  // Refs
  const inlineInputRef = useRef(null);

  // Toast helper
  const addToast = (message, type = 'success') => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  // Configure Axios authorization header whenever token changes
  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      localStorage.setItem('token', token);
    } else {
      delete axios.defaults.headers.common['Authorization'];
      localStorage.removeItem('token');
    }
  }, [token]);

  // Apply Theme class to document element
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Fetch boards if logged in and view is dashboard
  useEffect(() => {
    if (token && view === 'dashboard') {
      fetchBoards();
      fetchUsers();
    }
  }, [token, view]);

  // Real-time Echo Subscription
  useEffect(() => {
    if (!token || !selectedBoardId) return;

    const echoInstance = initEcho(token);
    const channel = echoInstance.join(`board.${selectedBoardId}`);

    channel
      .here((users) => {
        setPresentUsers(users);
      })
      .joining((userJoined) => {
        setPresentUsers((prev) => [...prev.filter((u) => u.id !== userJoined.id), userJoined]);
        addToast(`${userJoined.name} joined the board`, 'success');
      })
      .leaving((userLeft) => {
        setPresentUsers((prev) => prev.filter((u) => u.id !== userLeft.id));
        addToast(`${userLeft.name} left the board`, 'info');
      })
      .listen('CardMoved', (event) => {
        const { type } = event.data;
        console.log('Echo WebSocket Event Received:', event.data);

        if (type === 'card_moved') {
          const { card_id, old_column_id, new_column_id, new_position, card } = event.data;
          
          setBoard((prevBoard) => {
            if (!prevBoard) return prevBoard;
            const updated = { ...prevBoard };
            
            // Remove from old column
            const oldCol = updated.columns.find((c) => Number(c.id) === Number(old_column_id));
            if (oldCol) {
              oldCol.cards = oldCol.cards.filter((c) => Number(c.id) !== Number(card_id));
              oldCol.cards.forEach((c, idx) => c.position = idx);
            }

            // Insert into new column
            const newCol = updated.columns.find((c) => Number(c.id) === Number(new_column_id));
            if (newCol) {
              newCol.cards = newCol.cards.filter((c) => Number(c.id) !== Number(card_id));
              newCol.cards.splice(new_position, 0, card);
              newCol.cards.forEach((c, idx) => c.position = idx);
            }

            return updated;
          });
        } 
        
        else if (type === 'card_created') {
          const { card } = event.data;
          setBoard((prevBoard) => {
            if (!prevBoard) return prevBoard;
            const updated = { ...prevBoard };
            const col = updated.columns.find((c) => Number(c.id) === Number(card.column_id));
            if (col) {
              if (!col.cards.some((c) => Number(c.id) === Number(card.id))) {
                col.cards.push(card);
                col.cards.forEach((c, idx) => c.position = idx);
              }
            }
            return updated;
          });
        } 
        
        else if (type === 'card_updated') {
          const { card } = event.data;
          setBoard((prevBoard) => {
            if (!prevBoard) return prevBoard;
            const updated = { ...prevBoard };
            const col = updated.columns.find((c) => Number(c.id) === Number(card.column_id));
            if (col) {
              col.cards = col.cards.map((c) => (Number(c.id) === Number(card.id) ? card : c));
            }
            return updated;
          });

          // Check if currently editing this card
          setActiveCard((currentActive) => {
            if (currentActive && Number(currentActive.id) === Number(card.id)) {
              addToast(`This card was just updated by someone else.`, 'error');
              setEditTitle(card.title);
              setEditDescription(card.description || '');
              setEditAssignee(card.assigned_to || '');
              return card;
            }
            return currentActive;
          });
        } 
        
        else if (type === 'card_deleted') {
          const { card_id, column_id } = event.data;
          setBoard((prevBoard) => {
            if (!prevBoard) return prevBoard;
            const updated = { ...prevBoard };
            const col = updated.columns.find((c) => Number(c.id) === Number(column_id));
            if (col) {
              col.cards = col.cards.filter((c) => Number(c.id) !== Number(card_id));
              col.cards.forEach((c, idx) => c.position = idx);
            }
            return updated;
          });

          setActiveCard((currentActive) => {
            if (currentActive && Number(currentActive.id) === Number(card_id)) {
              addToast('The card you were editing was deleted by another user.', 'error');
              return null;
            }
            return currentActive;
          });
        }
      });

    return () => {
      echoInstance.leave(`board.${selectedBoardId}`);
    };
  }, [token, selectedBoardId]);

  // Keyboard shortcut listener ('n' / 'N' to open and focus card creator in the first column)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'n' || e.key === 'N') {
        const activeEl = document.activeElement;
        if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
          return; // Ignore shortcuts if focused in input fields
        }
        e.preventDefault();
        
        // Find the first column in the board and open the inline card creator
        if (board && board.columns && board.columns.length > 0) {
          const firstColId = board.columns[0].id;
          setActiveCreatorColumn(firstColId);
          setTimeout(() => {
            const textarea = document.querySelector(`.creator-textarea-${firstColId}`);
            if (textarea) textarea.focus();
          }, 100);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [board]);

  // API Call: Login
  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      const response = await axios.post('/api/login', { email, password });
      const { access_token, user: loggedUser } = response.data;
      
      setToken(access_token);
      setUser(loggedUser);
      localStorage.setItem('user', JSON.stringify(loggedUser));
      setView('dashboard');
      addToast(`Welcome back, ${loggedUser.name}!`, 'success');
    } catch (err) {
      setAuthError(err.response?.data?.message || 'Login failed. Please try again.');
    }
  };

  const handleLogout = () => {
    setToken('');
    setUser(null);
    localStorage.removeItem('user');
    setView('login');
    setBoard(null);
    setSelectedBoardId(null);
    addToast('Logged out successfully', 'success');
  };

  // API Call: Fetch boards list
  const fetchBoards = async () => {
    setDashboardLoading(true);
    try {
      const response = await axios.get('/api/boards');
      setBoards(response.data);
    } catch (err) {
      addToast('Failed to fetch boards.', 'error');
    } finally {
      setDashboardLoading(false);
    }
  };

  // API Call: Fetch all users
  const fetchUsers = async () => {
    try {
      const response = await axios.get('/api/users');
      setUsersList(response.data);
    } catch (err) {
      console.error('Failed to fetch users', err);
    }
  };

  // API Call: Create new Board
  const handleCreateBoard = async (e) => {
    e.preventDefault();
    if (!newBoardName.trim()) return;

    try {
      const response = await axios.post('/api/boards', { name: newBoardName });
      setBoards((prev) => [...prev, response.data]);
      setNewBoardName('');
      addToast('Board created successfully with default columns!', 'success');
    } catch (err) {
      addToast('Failed to create board.', 'error');
    }
  };

  // View specific board detail
  const handleOpenBoard = async (boardId) => {
    setSelectedBoardId(boardId);
    setBoardLoading(true);
    setView('board');
    try {
      const response = await axios.get(`/api/boards/${boardId}`);
      setBoard(response.data);
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to load board details.', 'error');
      setView('dashboard');
      setSelectedBoardId(null);
    } finally {
      setBoardLoading(false);
    }
  };

  // API Call: Add Column
  const handleCreateColumn = async (e) => {
    e.preventDefault();
    if (!newColumnName.trim()) return;

    try {
      const response = await axios.post(`/api/boards/${board.id}/columns`, { name: newColumnName });
      setBoard((prev) => ({
        ...prev,
        columns: [...prev.columns, response.data],
      }));
      setNewColumnName('');
      setIsCreatingColumn(false);
      addToast('Column added!', 'success');
    } catch (err) {
      addToast('Failed to add column.', 'error');
    }
  };

  // API Call: Create Card
  const handleCreateCard = async (columnId) => {
    const title = newCardTitles[columnId];
    if (!title || !title.trim()) return;

    try {
      const response = await axios.post(`/api/columns/${columnId}/cards`, { title });
      
      setBoard((prev) => {
        const updated = { ...prev };
        const col = updated.columns.find((c) => c.id === columnId);
        if (col) {
          col.cards.push(response.data);
        }
        return updated;
      });

      setNewCardTitles((prev) => ({ ...prev, [columnId]: '' }));
      setActiveCreatorColumn(null);
      addToast('Card created!', 'success');
    } catch (err) {
      addToast('Failed to create card.', 'error');
    }
  };

  // Drag-and-Drop Implementation
  const handleDragStart = (e, card, sourceColumnId) => {
    setDraggedCard({ ...card, sourceColumnId });
    e.dataTransfer.effectAllowed = 'move';
    // set standard drag data for cross-window failsafe
    e.dataTransfer.setData('text/plain', card.id.toString());
  };

  const handleDragEnd = () => {
    setDraggedCard(null);
    setDragOverColumnId(null);
  };

  const handleDragOver = (e, columnId) => {
    e.preventDefault();
    if (dragOverColumnId !== columnId) {
      setDragOverColumnId(columnId);
    }
  };

  const handleDragLeave = (e, columnId) => {
    if (dragOverColumnId === columnId) {
      setDragOverColumnId(null);
    }
  };

  const handleDrop = async (e, targetColumnId) => {
    e.preventDefault();
    if (!draggedCard) return;

    const sourceColumnId = draggedCard.sourceColumnId;
    if (sourceColumnId === targetColumnId) return; // Drop in same column is bypassed

    const previousBoard = JSON.parse(JSON.stringify(board));

    // Optimistic UI updates
    const updatedBoard = { ...board };
    const sourceCol = updatedBoard.columns.find((c) => c.id === sourceColumnId);
    const targetCol = updatedBoard.columns.find((c) => c.id === targetColumnId);

    if (!sourceCol || !targetCol) return;

    const cardIndex = sourceCol.cards.findIndex((c) => c.id === draggedCard.id);
    if (cardIndex === -1) return;

    const [movedCard] = sourceCol.cards.splice(cardIndex, 1);
    movedCard.column_id = targetColumnId;
    movedCard.position = targetCol.cards.length;
    targetCol.cards.push(movedCard);

    // Re-index cards positions in columns
    sourceCol.cards.forEach((c, idx) => c.position = idx);
    targetCol.cards.forEach((c, idx) => c.position = idx);

    // Render immediately
    setBoard(updatedBoard);

    try {
      await axios.patch(`/api/cards/${movedCard.id}/move`, {
        column_id: targetColumnId,
        position: movedCard.position,
      });
      addToast('Card moved!', 'success');
    } catch (err) {
      // Revert optimistic updates on error
      setBoard(previousBoard);
      const errorMessage = err.response?.data?.message || 'Failed to move card. Reverted.';
      addToast(errorMessage, 'error');

      // Log the exact error to backend
      axios.post('/api/log-error', {
        userAgent: navigator.userAgent,
        error: err.message,
        status: err.response?.status,
        data: err.response?.data,
        url: err.config?.url,
        headers: err.config?.headers,
      }).catch((e) => console.error('Failed to log error to backend:', e));
    }
  };

  // Open Edit Side Panel
  const handleOpenEditPanel = (card) => {
    setActiveCard(card);
    setEditTitle(card.title);
    setEditDescription(card.description || '');
    setEditAssignee(card.assigned_to || '');
  };

  const handleCloseEditPanel = () => {
    setActiveCard(null);
  };

  // API Call: Save Card details (with concurrent conflict checking)
  const handleSaveCardDetails = async (e) => {
    e.preventDefault();
    if (!editTitle.trim()) return;
    setIsSavingCard(true);

    try {
      const response = await axios.patch(`/api/cards/${activeCard.id}`, {
        title: editTitle,
        description: editDescription,
        assigned_to: editAssignee || null,
        updated_at: activeCard.updated_at, // Send the timestamp we last saw
      });

      // Update locally
      setBoard((prev) => {
        const updated = { ...prev };
        const col = updated.columns.find((c) => c.id === activeCard.column_id);
        if (col) {
          col.cards = col.cards.map((c) => (c.id === activeCard.id ? response.data : c));
        }
        return updated;
      });

      addToast('Card details saved!', 'success');
      handleCloseEditPanel();
    } catch (err) {
      if (err.response?.status === 409) {
        // Concurrency conflict detected!
        const serverCard = err.response.data.card;
        addToast('Conflict: This card was just updated by another user. Overwrites prevented!', 'error');
        // Refresh side panel with server details
        setActiveCard(serverCard);
        setEditTitle(serverCard.title);
        setEditDescription(serverCard.description || '');
        setEditAssignee(serverCard.assigned_to || '');
      } else {
        addToast('Failed to save card details.', 'error');
      }
    } finally {
      setIsSavingCard(false);
    }
  };

  // API Call: Delete Card
  const handleDeleteCard = async () => {
    if (!window.confirm('Are you sure you want to delete this card?')) return;

    try {
      await axios.delete(`/api/cards/${activeCard.id}`);
      
      // Update locally
      setBoard((prev) => {
        const updated = { ...prev };
        const col = updated.columns.find((c) => c.id === activeCard.column_id);
        if (col) {
          col.cards = col.cards.filter((c) => c.id !== activeCard.id);
          col.cards.forEach((c, idx) => c.position = idx);
        }
        return updated;
      });

      addToast('Card deleted!', 'success');
      handleCloseEditPanel();
    } catch (err) {
      addToast('Failed to delete card.', 'error');
    }
  };

  // Helper: Find username by ID
  const getUserName = (userId) => {
    const found = usersList.find((u) => u.id === userId);
    return found ? found.name : 'Unknown';
  };

  // Helper: Get user initials
  const getInitials = (name) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  // Render Login View
  if (view === 'login') {
    return (
      <div className="login-wrapper">
        <div className="login-card glass-panel animate-fade">
          <div className="login-logo">Live<span>Board</span></div>
          <p className="login-title">Real-time Collaborative Kanban Board</p>
          
          {authError && <div style={{ color: 'var(--danger-color)', marginBottom: '16px', fontSize: '14px', fontWeight: 600 }}>{authError}</div>}
          
          <form onSubmit={handleLogin}>
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                type="email"
                className="form-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Password</label>
              <input
                type="password"
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn-primary" style={{ marginTop: '10px' }}>
              Sign In
            </button>
          </form>

          <div style={{ marginTop: '24px', fontSize: '13px', color: 'var(--text-secondary)', textAlign: 'left', lineHeight: '1.6' }}>
            <strong style={{ color: 'var(--text-primary)' }}>Seeded credentials:</strong><br />
            1. Email: <code>user1@example.com</code> / Password: <code>password</code><br />
            2. Email: <code>user2@example.com</code> / Password: <code>password</code>
          </div>
        </div>

        {/* Toast Notification Mount */}
        <div className="toast-container">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast-${t.type}`}>{t.message}</div>
          ))}
        </div>
      </div>
    );
  }

  // Main UI Navbar
  const navbarElement = (
    <nav className="navbar">
      <div className="nav-brand" onClick={() => setView('dashboard')}>
        Live<span>Board</span>
      </div>
      <div className="nav-actions">
        <button
          className="btn-icon"
          onClick={() => setTheme((curr) => (curr === 'light' ? 'dark' : 'light'))}
          title="Toggle light/dark mode"
        >
          {theme === 'light' ? '🌙' : '☀️'}
        </button>
        {user && (
          <div className="user-info">
            <span className="user-avatar" title={user.email}>{getInitials(user.name)}</span>
            <span style={{ fontSize: '14px', fontWeight: 600 }}>{user.name}</span>
          </div>
        )}
        <button className="btn-secondary" onClick={handleLogout}>
          Sign Out
        </button>
      </div>
    </nav>
  );

  // Render Dashboard View (Boards list)
  if (view === 'dashboard') {
    return (
      <div className="app-container">
        {navbarElement}
        <div className="dashboard-container animate-fade">
          <div className="dashboard-header">
            <h1 className="dashboard-title">Your Workspaces</h1>
          </div>

          <div className="boards-grid">
            {boards.map((b) => (
              <div key={b.id} className="board-card glass-panel" onClick={() => handleOpenBoard(b.id)}>
                <div className="board-card-name">{b.name}</div>
                <div className="board-card-meta">
                  Owner: {b.owner?.name === user.name ? 'You' : b.owner?.name}<br />
                  Members: {b.members?.length + 1 || 1} active
                </div>
              </div>
            ))}

            <form onSubmit={handleCreateBoard} className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '160px' }}>
              <div style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text-secondary)', marginBottom: '8px' }}>Create New Board</div>
              <input
                type="text"
                placeholder="Board name..."
                className="form-input"
                value={newBoardName}
                onChange={(e) => setNewBoardName(e.target.value)}
                required
                style={{ padding: '8px 12px', fontSize: '14px', marginBottom: '8px' }}
              />
              <button type="submit" className="btn-primary" style={{ padding: '8px 12px', fontSize: '14px' }}>
                Create Board
              </button>
            </form>
          </div>
          
          {dashboardLoading && (
            <div style={{ textAlign: 'center', marginTop: '40px', color: 'var(--text-secondary)' }}>
              Loading boards...
            </div>
          )}
        </div>

        {/* Toast Notification Mount */}
        <div className="toast-container">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast-${t.type}`}>{t.message}</div>
          ))}
        </div>
      </div>
    );
  }

  // Render Board BoardView View
  if (view === 'board') {
    return (
      <div className="app-container">
        {navbarElement}
        <div className="board-view-container animate-fade">
          <div className="board-subheader">
            <div className="board-title-section">
              <button className="btn-secondary" onClick={() => { setView('dashboard'); setBoard(null); setSelectedBoardId(null); }}>
                ← Workspaces
              </button>
              <h2 className="board-title">{board?.name || 'Loading board...'}</h2>
            </div>
            
            {/* Presence Channel Indicators */}
            <div className="presence-section">
              <span className="presence-label">Viewing now:</span>
              <div className="presence-avatars">
                {presentUsers.map((u) => (
                  <div
                    key={u.id}
                    className="presence-avatar"
                    title={`${u.name} (${u.email})`}
                    style={{
                      background: `linear-gradient(135deg, ${u.id === user.id ? '#6366f1' : '#f43f5e'}, ${u.id === user.id ? '#4f46e5' : '#e11d48'})`,
                    }}
                  >
                    {getInitials(u.name)}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {boardLoading ? (
            <div className="board-columns-scrollable">
              {[1, 2, 3].map((i) => (
                <div key={i} className="column-container" style={{ padding: '16px' }}>
                  <div className="skeleton skeleton-title"></div>
                  <div className="skeleton skeleton-card"></div>
                  <div className="skeleton skeleton-card"></div>
                </div>
              ))}
            </div>
          ) : (
            <div className="board-columns-scrollable">
              {/* Columns */}
              {board?.columns?.map((col) => (
                <div
                  key={col.id}
                  className={`column-container ${dragOverColumnId === col.id ? 'drag-over' : ''}`}
                  onDragOver={(e) => handleDragOver(e, col.id)}
                  onDragLeave={(e) => handleDragLeave(e, col.id)}
                  onDrop={(e) => handleDrop(e, col.id)}
                >
                  <div className="column-header">
                    <span className="column-title">{col.name}</span>
                    <span className="card-count-badge">{col.cards?.length || 0}</span>
                  </div>

                  <div className="column-cards-list">
                    {col.cards?.map((card) => (
                      <div
                        key={card.id}
                        className="card-wrapper"
                        draggable
                        onDragStart={(e) => handleDragStart(e, card, col.id)}
                        onDragEnd={handleDragEnd}
                        onClick={() => handleOpenEditPanel(card)}
                      >
                        <div className="card-title">{card.title}</div>
                        {card.description && (
                          <p className="card-desc-preview">{card.description}</p>
                        )}
                        <div className="card-footer">
                          <div>
                            {card.assigned_to ? (
                              <span
                                className="card-assignee-badge"
                                title={`Assigned to ${getUserName(card.assigned_to)}`}
                              >
                                {getInitials(getUserName(card.assigned_to))}
                              </span>
                            ) : (
                              <span className="card-unassigned" title="Unassigned">👤</span>
                            )}
                          </div>
                          <span className="card-meta-date">
                            {new Date(card.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Inline Card Creator at the bottom */}
                  <div className="inline-card-creator">
                    {activeCreatorColumn === col.id ? (
                      <div className="inline-creator-form">
                        <textarea
                          placeholder="Type card title..."
                          className={`inline-creator-textarea creator-textarea-${col.id}`}
                          value={newCardTitles[col.id] || ''}
                          onChange={(e) => setNewCardTitles((prev) => ({ ...prev, [col.id]: e.target.value }))}
                          ref={inlineInputRef}
                        />
                        <div className="inline-creator-actions">
                          <button className="btn-secondary" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => setActiveCreatorColumn(null)}>
                            Cancel
                          </button>
                          <button className="btn-primary" style={{ padding: '4px 12px', fontSize: '12px', width: 'auto' }} onClick={() => handleCreateCard(col.id)}>
                            Add Card
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="inline-creator-collapsed" onClick={() => setActiveCreatorColumn(col.id)}>
                        <span>+</span> Add card
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Add Column Button */}
              <div className="add-column-container">
                {isCreatingColumn ? (
                  <form onSubmit={handleCreateColumn} className="add-column-form">
                    <input
                      type="text"
                      placeholder="Column title..."
                      value={newColumnName}
                      onChange={(e) => setNewColumnName(e.target.value)}
                      required
                      autoFocus
                    />
                    <div className="add-column-actions">
                      <button type="submit" className="btn-primary" style={{ padding: '6px 12px', fontSize: '12px', width: 'auto' }}>
                        Add Column
                      </button>
                      <button type="button" className="btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => setIsCreatingColumn(false)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="add-column-collapsed" onClick={() => setIsCreatingColumn(true)}>
                    + Add another column
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Side Panel Overlay & Panel for Card Editing */}
        {activeCard && (
          <div className="side-panel-overlay" onClick={handleCloseEditPanel}>
            <div className="side-panel" onClick={(e) => e.stopPropagation()}>
              <div className="side-panel-header">
                <span className="side-panel-header-title">Card Details</span>
                <button className="btn-icon" onClick={handleCloseEditPanel} style={{ border: 'none', fontSize: '20px' }}>
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveCardDetails} className="side-panel-content">
                <div className="form-group">
                  <label className="form-label">Title</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Description</label>
                  <textarea
                    className="form-input"
                    style={{ minHeight: '120px', resize: 'vertical' }}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="Write a description for this card..."
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Assignee</label>
                  <select
                    className="form-input"
                    value={editAssignee}
                    onChange={(e) => setEditAssignee(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {usersList.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <button type="submit" className="btn-primary" disabled={isSavingCard}>
                    {isSavingCard ? 'Saving...' : 'Save Changes'}
                  </button>
                  <button type="button" className="btn-secondary" style={{ color: 'var(--danger-color)', borderColor: 'var(--danger-color)' }} onClick={handleDeleteCard}>
                    Delete Card
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Global Keyboard Shortcut Helper Badge */}
        <div className="shortcuts-footer-hint">
          Press <span className="shortcut-badge">N</span> to create a card in the first column
        </div>

        {/* Toast Notification Mount */}
        <div className="toast-container">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast-${t.type}`}>{t.message}</div>
          ))}
        </div>
      </div>
    );
  }
}

export default App;
