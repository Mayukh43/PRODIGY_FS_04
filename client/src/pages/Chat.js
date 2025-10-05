import React, { useEffect, useState, useContext } from 'react';
import axios from 'axios';
import { AuthContext } from '../contexts/AuthContext';
import { SocketContext } from '../contexts/SocketContext';
import MessageList from '../components/MessageList';
import MessageInput from '../components/MessageInput';
import RoomsList from '../components/RoomsList';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5000';

export default function Chat() {
  const { user, logout } = useContext(AuthContext);
  const { socket, joinRoom, sendMessage, onlineUsers, emitTyping } = useContext(SocketContext);

  const [rooms, setRooms] = useState([]);
  const [currentRoom, setCurrentRoom] = useState('general');
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [activePrivateUser, setActivePrivateUser] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const r = await axios.get(`${API}/api/rooms`);
        setRooms(r.data);
        const u = await axios.get(`${API}/api/rooms/users`);
        setUsers(u.data.filter(x => x._id !== user.id));
      } catch (err) {
        console.error("Error fetching rooms/users:", err);
      }
    };
    fetchData();
  }, [user.id]);

  useEffect(() => {
    if (!currentRoom) return;
    const load = async () => {
      try {
        const res = await axios.get(`${API}/api/messages/${currentRoom}`);
        setMessages(res.data);
        joinRoom(currentRoom);
      } catch (err) {
        console.error("Error loading messages:", err);
      }
    };
    load();
    return () => {
      if (socket) socket.emit('leaveRoom', currentRoom);
    };
  }, [currentRoom, joinRoom, socket]);

  useEffect(() => {
    if (!socket) return;
    const handleNew = (msg) => {
      if (msg.room === currentRoom && msg.sender !== user.id) {
        setMessages(prev => [...prev, msg]);
      }
    };
    socket.on('newMessage', handleNew);
    socket.on('privateMessage', handleNew);
    return () => {
      socket.off('newMessage', handleNew);
      socket.off('privateMessage', handleNew);
    };
  }, [socket, currentRoom, user.id]);

  const handleSend = (text, toUserId = null) => {
    if (!text.trim()) return;
    if (!toUserId && currentRoom.startsWith('private_')) {
      const ids = currentRoom.replace('private_', '').split('_');
      toUserId = ids.find(id => id !== user.id);
    }
    const msg = {
      _id: Date.now(),
      room: currentRoom,
      content: text,
      sender: user.id,
      to: toUserId,
      createdAt: new Date()
    };
    setMessages(prev => [...prev, msg]);
    sendMessage({ room: currentRoom, content: text, toUserId });
  };

  let activeUserId = null;
  if (currentRoom.startsWith('private_')) {
    const ids = currentRoom.replace('private_', '').split('_');
    activeUserId = ids.find(id => id !== user.id);
  }

  return (
    <>
      <style>
        {`
          body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: #1a1b26;
            margin: 0;
            padding: 0;
          }
          .chat-container {
            display: flex;
            height: 100vh;
            background: #1a1b26;
          }
          .sidebar {
            width: 280px;
            border-right: 1px solid #333;
            background: #2a2b38;
            display: flex;
            flex-direction: column;
            box-shadow: 2px 0 5px rgba(0,0,0,0.3);
            overflow: hidden;
            color: #f5f5f5;
          }
          .sidebar-header {
            padding: 20px;
            text-align: center;
            border-bottom: 1px solid #444;
          }
          .sidebar-header h3 {
            margin: 0;
            color: #f5f5f5;
          }
          .logout-btn {
            margin-top: 10px;
            padding: 8px 14px;
            border: none;
            border-radius: 6px;
            background: #ff4d4f;
            color: #fff;
            font-weight: 500;
            cursor: pointer;
            transition: background 0.3s;
          }
          .logout-btn:hover {
            background: #d9363e;
          }
          .sidebar-content {
            padding: 10px;
            flex: 1;
            overflow-y: auto;
          }
          .sidebar-content h4 {
            margin: 10px 0;
            color: #d3d3d3;
          }
          .user-list {
            list-style: none;
            padding: 0;
          }
          .user-item {
            margin-bottom: 8px;
          }
          .user-btn {
            width: 100%;
            text-align: left;
            padding: 8px 12px;
            border: none;
            border-radius: 8px;
            background: #1f2029;
            color: #f5f5f5;
            cursor: pointer;
            display: flex;
            justify-content: space-between;
            align-items: center;
            transition: all 0.3s;
          }
          .user-btn:hover,
          .user-btn.active {
            background: #ffeba7;
            color: #5e6681;
          }
          .user-btn .status {
            font-size: 12px;
          }
          .main-chat {
            flex: 1;
            display: flex;
            flex-direction: column;
            background: #1a1b26;
          }
          .chat-header {
            padding: 15px 20px;
            border-bottom: 1px solid #6260fc;
            background: #2a2b38;
            color: #f5f5f5;
            font-weight: 600;
            font-size: 16px;
          }
          .messages-container {
            flex: 1;
            padding: 15px 20px;
            overflow-y: auto;
            background: #1f2029;
            display: flex;
            flex-direction: column;
            gap: 10px;
            color: #f5f5f5;
          }
          .input-container {
            padding: 15px;
            border-top: 1px solid #6260fc;
            background: #2a2b38;
          }
        `}
      </style>

      <div className="chat-container">
        {/* Sidebar */}
        <aside className="sidebar">
          <div className="sidebar-header">
            <h3>{user.name}</h3>
            <button className="logout-btn" onClick={logout}>Logout</button>
          </div>

          <div className="sidebar-content">
            <h4>Rooms</h4>
            <RoomsList
              rooms={rooms}
              current={currentRoom}
              onSelect={(room) => {
                setActivePrivateUser(null);
                setCurrentRoom(room);
              }}
            />

            <h4>Users</h4>
            <ul className="user-list">
              {users.map(u => (
                <li key={u._id} className="user-item">
                  <button
                    className={`user-btn ${activePrivateUser?._id === u._id ? 'active' : ''}`}
                    onClick={() => {
                      const room = `private_${[user.id, u._id].sort().join('_')}`;
                      setActivePrivateUser(u);
                      setCurrentRoom(room);
                    }}
                  >
                    {u.name} <span className="status">{onlineUsers.includes(u._id) ? '🟢' : '⚪'}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Main Chat */}
        <main className="main-chat">
          <div className="chat-header">
            {activePrivateUser
              ? `Private chat with ${activePrivateUser.name}`
              : `Room: ${currentRoom}`}
          </div>

          <div className="messages-container">
            <MessageList messages={messages} currentUserId={user.id} />
          </div>

          <div className="input-container">
            <MessageInput
              onSend={(text) => handleSend(text, activeUserId)}
              onTyping={(isTyping) => emitTyping({ room: currentRoom, isTyping })}
              toUserId={activeUserId}
            />
          </div>
        </main>
      </div>
    </>
  );
}
