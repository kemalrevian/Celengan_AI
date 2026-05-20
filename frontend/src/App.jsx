import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { Mic, Camera, Send, Wallet, Square, User, Lock, Briefcase, Target, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { PieChart, Pie, Cell, BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';

function App() {
  // --- STATE UNTUK NAVIGASI LAYAR ---
  const [currentScreen, setCurrentScreen] = useState('login'); // 'login', 'onboarding', atau 'chat'
  const [userData, setUserData] = useState(null);

  // --- STATE UNTUK LOGIN & ONBOARDING ---
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [jobStatus, setJobStatus] = useState('');
  const [financialGoal, setFinancialGoal] = useState('');
  const [initialBalance, setInitialBalance] = useState(0);

  // --- STATE UNTUK REGISTER ---
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // --- STATE UNTUK CHAT DASHBOARD (Persis seperti sebelumnya) ---
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [balance, setBalance] = useState(0);
  const [isRecording, setIsRecording] = useState(false);

  // --- STATE NAVIGASI BULAN ---
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1); // 1-12
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());

  const NAMA_BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

  const formatMonthLabel = (month, year) => {
    const nowM = now.getMonth() + 1;
    const nowY = now.getFullYear();
    if (month === nowM && year === nowY) return `Bulan Ini · ${NAMA_BULAN[month-1]} ${year}`;
    if (month === nowM - 1 && year === nowY) return `Bulan Lalu · ${NAMA_BULAN[month-1]} ${year}`;
    return `${NAMA_BULAN[month-1]} ${year}`;
  };

  const goToPrevMonth = () => {
    if (selectedMonth === 1) { setSelectedMonth(12); setSelectedYear(y => y - 1); }
    else setSelectedMonth(m => m - 1);
  };

  const goToNextMonth = () => {
    const isCurrentMonth = selectedMonth === now.getMonth() + 1 && selectedYear === now.getFullYear();
    if (isCurrentMonth) return; // Tidak bisa maju ke depan
    if (selectedMonth === 12) { setSelectedMonth(1); setSelectedYear(y => y + 1); }
    else setSelectedMonth(m => m + 1);
  };
  
  const fileInputRef = useRef(null);
  const mediaRecorder = useRef(null);
  const audioChunks = useRef([]);

  // ==========================================
  // FUNGSI AUTENTIKASI & PROFIL
  // ==========================================
  const handleLogin = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await axios.post('http://127.0.0.1:8000/api/auth/login', { email, password });
      const user = res.data.user_data;
      setUserData(user);
      
      // Sapaan personal dari AI
      setMessages([
        { sender: 'ai', type: 'text', text: `Halo! Saya adalah Celengan.ai, asisten keuangan pribadi kamu. Ada yang mau dicatat atau dihitung hari ini?` }
      ]);

      // Cek apakah user sudah punya pekerjaan/profil, jika belum lempar ke onboarding
      if (!user.job_status) {
        setCurrentScreen('onboarding');
      } else {
        fetchBalance(user);
        setCurrentScreen('chat');
      }
    } catch (error) {
      alert("Oops! Email atau password salah, bro.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await axios.post('http://127.0.0.1:8000/api/auth/register', {
        name: regName,
        email: regEmail,
        password: regPassword
      });
      alert(res.data.message); // Kasih notif sukses
      setCurrentScreen('login'); // Pindah otomatis ke halaman login
    } catch (error) {
      alert(error.response?.data?.detail || "Gagal membuat akun.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleOnboarding = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await axios.put('http://127.0.0.1:8000/api/auth/onboarding', {
        user_id: userData.id,
        job_status: jobStatus,
        financial_goal: financialGoal,
        initial_balance: Number(initialBalance)
      });
      // Update data lokal
      const updatedUser = { ...userData, job_status: jobStatus, financial_goal: financialGoal, initial_balance: Number(initialBalance) };
      setUserData(updatedUser);
      fetchBalance(updatedUser);
      setCurrentScreen('chat');
    } catch (error) {
      alert("Gagal menyimpan profil.");
    } finally {
      setIsLoading(false);
    }
  };

  // ==========================================
  // FUNGSI CHAT & TRANSAKSI (Sama seperti kemarin)
  // ==========================================
  const fetchBalance = async (currentUserData = null, month = null, year = null) => {
    // Gunakan userData dari parameter atau dari state
    const user = currentUserData || userData;
    if (!user?.id) return;
    const m = month ?? selectedMonth;
    const y = year ?? selectedYear;
    try {
      const response = await axios.get(
        `http://127.0.0.1:8000/api/transactions/?user_id=${user.id}&month=${m}&year=${y}`
      );
      const transactions = response.data.data || [];
      
      let totalExpense = 0;
      transactions.forEach(trx => {
        if (trx.type === 'expense') {
          totalExpense += Number(trx.amount);
        }
      });
      
      setBalance(totalExpense);
    } catch (error) {
      console.error("Gagal menarik data transaksi:", error);
    }
  };

  useEffect(() => {
    if (currentScreen === 'chat' && userData?.id) {
      fetchBalance(userData, selectedMonth, selectedYear);
    }
  }, [currentScreen, userData, selectedMonth, selectedYear]);

  const handleSendMessage = async (customText = null) => {
    // support sending text directly from chips (bypassing state delay)
    const userMessage = typeof customText === 'string' ? customText : inputText;
    if (!userMessage.trim()) return;

    // Prepare history: take the last 4 text messages
    const chatHistory = messages
      .filter(m => m.type === 'text' || m.type === undefined)
      .slice(-4)
      .map(m => ({ role: m.sender, content: m.text }));

    setMessages(prev => [...prev, { sender: 'user', type: 'text', text: userMessage }]);
    if (typeof customText !== 'string') setInputText('');
    setIsLoading(true);
    try {
      const response = await axios.post('http://127.0.0.1:8000/api/chat/', { 
        message: userMessage, 
        user_id: userData.id,
        history: chatHistory
      });
      const resData = response.data;
      if (resData.type === 'chart') {
        setMessages(prev => [...prev, { sender: 'ai', type: 'chart', chartData: resData.data }]);
      } else {
        setMessages(prev => [...prev, { sender: 'ai', type: 'text', text: resData.reply }]);
      }
      fetchBalance();
    } catch (error) {
      setMessages(prev => [...prev, { sender: 'ai', type: 'text', text: 'Server error nih bro.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setMessages(prev => [...prev, { sender: 'user', text: `📸 Mengunggah struk: ${file.name}...` }]);
    setIsLoading(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("user_id", userData.id);
    try {
      const response = await axios.post('http://127.0.0.1:8000/api/transactions/scan', formData);
      const data = response.data.saved_data;
      setMessages(prev => [...prev, { sender: 'ai', text: `Struk dicatat! 📝<br/>Kategori: **${data.category}**<br/>Total: **Rp ${data.amount.toLocaleString('id-ID')}**` }]);
      fetchBalance(); 
    } catch (error) {
      setMessages(prev => [...prev, { sender: 'ai', text: 'Gagal memproses struk.' }]);
    } finally {
      setIsLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder.current = new MediaRecorder(stream);
      audioChunks.current = [];
      mediaRecorder.current.ondataavailable = (e) => { if (e.data.size > 0) audioChunks.current.push(e.data); };
      mediaRecorder.current.onstop = async () => {
        const audioBlob = new Blob(audioChunks.current, { type: 'audio/webm' });
        const formData = new FormData();
        formData.append("file", audioBlob, "voice.webm");
        formData.append("user_id", userData.id);
        setMessages(prev => [...prev, { sender: 'user', text: `🎤 Mengirim Voice Note...` }]);
        setIsLoading(true);
        try {
          const response = await axios.post('http://127.0.0.1:8000/api/transactions/voice', formData);
          const resData = response.data;

          // Tampilkan teks transkripsi sebagai pesan user (biar kelihatan kayak ngobrol)
          if (resData.transcription) {
            setMessages(prev => {
              const updated = [...prev];
              updated[updated.length - 1] = { sender: 'user', text: `🎤 "${resData.transcription}"` };
              return updated;
            });
          }

          if (resData.intent === 'transaction') {
            const data = resData.saved_data;
            setMessages(prev => [...prev, { sender: 'ai', type: 'text', text: `Suara dicatat! 🗣️<br/>Kategori: **${data.category}**<br/>Total: **Rp ${data.amount.toLocaleString('id-ID')}**` }]);
            fetchBalance();
          } else {
            // Bisa berupa chart atau teks
            if (resData.type === 'chart') {
              setMessages(prev => [...prev, { sender: 'ai', type: 'chart', chartData: resData.data }]);
            } else {
              setMessages(prev => [...prev, { sender: 'ai', type: 'text', text: resData.reply }]);
            }
          }
        } catch (error) {
          setMessages(prev => [...prev, { sender: 'ai', text: 'Gagal memproses suara.' }]);
        } finally {
          setIsLoading(false);
        }
      };
      mediaRecorder.current.start();
      setIsRecording(true);
    } catch (error) {
      alert("Izinkan akses mikrofon ya!");
    }
  };

  const stopRecording = () => {
    if (mediaRecorder.current && mediaRecorder.current.state === "recording") {
      mediaRecorder.current.stop();
      setIsRecording(false);
    }
  };

  // ==========================================
  // RENDER LAYAR
  // ==========================================

  // 1. LAYAR LOGIN
  if (currentScreen === 'login') {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center font-sans p-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl overflow-hidden">
          <div className="bg-blue-600 p-8 text-center text-white">
            <h1 className="text-3xl font-bold mb-2">Celengan.ai</h1>
            <p className="text-blue-200">Financial Butler Gen Z</p>
          </div>
          <form onSubmit={handleLogin} className="p-8 space-y-6">
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">Email</label>
              <div className="flex items-center border border-gray-300 rounded-xl px-3 py-2 focus-within:ring-2 focus-within:ring-blue-500">
                <User size={20} className="text-gray-400 mr-2" />
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} required className="w-full focus:outline-none" placeholder="email@celengan.ai" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">Password</label>
              <div className="flex items-center border border-gray-300 rounded-xl px-3 py-2 focus-within:ring-2 focus-within:ring-blue-500">
                <Lock size={20} className="text-gray-400 mr-2" />
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} required className="w-full focus:outline-none" placeholder="••••••••" />
              </div>
            </div>
            <button type="submit" disabled={isLoading} className="w-full bg-blue-600 text-white rounded-xl py-3 font-semibold hover:bg-blue-700 transition flex justify-center items-center">
              {isLoading ? 'Mengecek...' : 'Masuk Sekarang'} <ArrowRight size={20} className="ml-2" />
            </button>
            
            {/* TAMBAHAN: Tombol pindah ke halaman daftar */}
            <p className="text-center text-sm text-gray-500 mt-4">
              Belum punya akun? <button type="button" onClick={() => setCurrentScreen('register')} className="text-blue-600 font-semibold hover:underline">Daftar di sini</button>
            </p>
          </form>
        </div>
      </div>
    );
  }

  // 1.5 LAYAR REGISTER (BARU)
  if (currentScreen === 'register') {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center font-sans p-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl overflow-hidden">
          <div className="bg-green-500 p-8 text-center text-white">
            <h1 className="text-3xl font-bold mb-2">Buat Akun</h1>
            <p className="text-green-100">Mulai atur keuanganmu hari ini!</p>
          </div>
          <form onSubmit={handleRegister} className="p-8 space-y-5">
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">Nama Panggilan</label>
              <input type="text" value={regName} onChange={e => setRegName(e.target.value)} required className="w-full border border-gray-300 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-green-500" placeholder="Misal: Kemal" />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">Email</label>
              <input type="email" value={regEmail} onChange={e => setRegEmail(e.target.value)} required className="w-full border border-gray-300 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-green-500" placeholder="email@domain.com" />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">Password</label>
              <input type="password" value={regPassword} onChange={e => setRegPassword(e.target.value)} required className="w-full border border-gray-300 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-green-500" placeholder="Minimal 6 karakter" />
            </div>
            <button type="submit" disabled={isLoading} className="w-full bg-green-500 text-white rounded-xl py-3 font-semibold hover:bg-green-600 transition mt-4">
              {isLoading ? 'Memproses...' : 'Daftar Sekarang'}
            </button>
            
            <p className="text-center text-sm text-gray-500 mt-4">
              Sudah punya akun? <button type="button" onClick={() => setCurrentScreen('login')} className="text-green-600 font-semibold hover:underline">Masuk di sini</button>
            </p>
          </form>
        </div>
      </div>
    );
  }

  // 2. LAYAR ONBOARDING
  if (currentScreen === 'onboarding') {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center font-sans p-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl p-8 space-y-6">
          <h2 className="text-2xl font-bold text-gray-800 text-center">Atur Profilmu 🚀</h2>
          <p className="text-center text-gray-500 text-sm">Biar AI kita makin nyambung pas diajak ngobrol.</p>
          
          <form onSubmit={handleOnboarding} className="space-y-5">
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2 flex items-center"><Briefcase size={16} className="mr-2"/> Status Pekerjaan</label>
              <select value={jobStatus} onChange={e => setJobStatus(e.target.value)} required className="w-full border border-gray-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-blue-500">
                <option value="">Pilih status...</option>
                <option value="Pelajar/Mahasiswa">Pelajar / Mahasiswa</option>
                <option value="Pekerja Kantoran">Pekerja Kantoran</option>
                <option value="Freelancer">Freelancer / Kreator</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2 flex items-center"><Target size={16} className="mr-2"/> Target Finansial Bulan Ini</label>
              <input type="text" value={financialGoal} onChange={e => setFinancialGoal(e.target.value)} required placeholder="Contoh: Nabung buat konser" className="w-full border border-gray-300 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
              <label className="text-sm font-medium text-blue-900 block mb-2">Saldo Awal Bulan Ini (Opsional)</label>
              <p className="text-xs text-blue-600 mb-2">Boleh dikosongkan (0) jika privasi, AI akan tetap mencatat cash flow-mu.</p>
              <div className="flex items-center bg-white border border-blue-200 rounded-xl px-3 py-2">
                <span className="text-gray-500 font-semibold mr-2">Rp</span>
                <input type="number" value={initialBalance} onChange={e => setInitialBalance(e.target.value)} className="w-full focus:outline-none text-gray-800 font-medium" />
              </div>
            </div>
            <button type="submit" disabled={isLoading} className="w-full bg-green-500 text-white rounded-xl py-3 font-semibold hover:bg-green-600 transition">
              {isLoading ? 'Menyimpan...' : 'Mulai Celengan.ai'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 3. LAYAR UTAMA (DASHBOARD CHAT)
  return (
    <div className="min-h-screen bg-gray-100 flex justify-center font-sans">
      <div className="w-full max-w-md bg-white shadow-xl flex flex-col h-screen overflow-hidden">
        
        <header className="bg-blue-600 text-white p-4 shadow-md z-10 flex justify-between items-center">
          <div>
            <h1 className="text-xl font-bold tracking-wide">Celengan.ai</h1>
            <p className="text-blue-200 text-xs">Hi, {userData?.name}!</p>
          </div>
          {/* Tombol Logout Sederhana */}
          <button onClick={() => setCurrentScreen('login')} className="bg-blue-700 hover:bg-blue-800 px-3 py-1 rounded-lg text-xs font-semibold">Keluar</button>
        </header>

        <main className="flex-1 overflow-y-auto p-4 bg-gray-50 flex flex-col space-y-4">
          <div className="bg-gradient-to-r from-blue-500 to-blue-700 rounded-2xl p-5 text-white shadow-lg transition-all duration-500">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <Wallet size={18} className="text-blue-200" />
                <span className="font-medium text-blue-100 text-sm">Total Pengeluaran</span>
              </div>
              {/* Navigasi Bulan */}
              <div className="flex items-center space-x-1">
                <button
                  onClick={goToPrevMonth}
                  className="p-1 rounded-full hover:bg-blue-400/40 transition-colors"
                  title="Bulan sebelumnya"
                >
                  <ChevronLeft size={18} className="text-blue-200" />
                </button>
                <span className="text-xs font-semibold text-blue-100 min-w-[110px] text-center">
                  {formatMonthLabel(selectedMonth, selectedYear)}
                </span>
                <button
                  onClick={goToNextMonth}
                  disabled={selectedMonth === now.getMonth() + 1 && selectedYear === now.getFullYear()}
                  className="p-1 rounded-full hover:bg-blue-400/40 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  title="Bulan berikutnya"
                >
                  <ChevronRight size={18} className="text-blue-200" />
                </button>
              </div>
            </div>
            <h2 className="text-3xl font-bold">Rp {balance.toLocaleString('id-ID')}</h2>
          </div>

          <div className="flex flex-col space-y-3 mt-4">
            {messages.map((msg, index) => {
              const isUser = msg.sender === 'user';
              const bubbleBase = `rounded-2xl shadow-sm border ${isUser ? 'self-end bg-blue-100 border-blue-200 rounded-tr-none text-blue-900' : 'self-start bg-white border-gray-100 rounded-tl-none text-gray-800'}`;

              // --- Bubble Chart ---
              if (msg.type === 'chart') {
                const COLORS = ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4','#f97316','#84cc16'];
                const { chart_type, title, data } = msg.chartData || {};
                const fmtRp = (v) => `Rp ${Number(v).toLocaleString('id-ID')}`;
                const total = (data || []).reduce((s, d) => s + Number(d.value), 0);

                const CustomTooltip = ({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const { name, value } = payload[0].payload;
                    const pct = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                    return (
                      <div style={{background:'#1e293b',borderRadius:8,padding:'6px 10px'}}>
                        <p style={{color:'#94a3b8',fontSize:11,margin:0}}>{name}</p>
                        <p style={{color:'#fff',fontSize:13,fontWeight:700,margin:'2px 0 0'}}>{fmtRp(value)}</p>
                        {chart_type === 'pie' && <p style={{color:'#60a5fa',fontSize:11,margin:0}}>{pct}% dari total</p>}
                      </div>
                    );
                  }
                  return null;
                };

                return (
                  <div key={index} className="self-start bg-white border border-gray-100 rounded-2xl rounded-tl-none shadow-sm w-full max-w-[96%] overflow-hidden">
                    {/* Header */}
                    <div className="px-4 pt-4 pb-2 border-b border-gray-50">
                      <p className="text-xs font-bold text-gray-700 uppercase tracking-wide">📊 {title || 'Grafik'}</p>
                    </div>

                    {/* Chart area */}
                    <div className="p-3">
                      {(!data || data.length === 0) ? (
                        <p className="text-sm text-gray-400 italic text-center py-6">Belum ada data untuk ditampilkan.</p>
                      ) : chart_type === 'pie' ? (
                        <ResponsiveContainer width="100%" height={260}>
                          <PieChart>
                            <Pie
                              data={data}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="45%"
                              outerRadius={95}
                              innerRadius={50}
                              paddingAngle={2}
                            >
                              {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} stroke="none" />)}
                            </Pie>
                            <Tooltip content={<CustomTooltip />} />
                            <Legend
                              layout="horizontal"
                              verticalAlign="bottom"
                              align="center"
                              iconType="circle"
                              iconSize={8}
                              wrapperStyle={{fontSize:'11px', paddingTop:'12px', lineHeight:'20px'}}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      ) : chart_type === 'bar' ? (
                        <ResponsiveContainer width="100%" height={240}>
                          <BarChart data={data} margin={{top:8, right:12, left:4, bottom:48}}>
                            <XAxis
                              dataKey="name"
                              tick={{fontSize:10, fill:'#64748b'}}
                              angle={-30}
                              textAnchor="end"
                              interval={0}
                              tickLine={false}
                            />
                            <YAxis
                              tickFormatter={(v) => v >= 1000000 ? `${(v/1000000).toFixed(1)}jt` : `${(v/1000).toFixed(0)}k`}
                              tick={{fontSize:10, fill:'#64748b'}}
                              axisLine={false}
                              tickLine={false}
                              width={44}
                            />
                            <Tooltip content={<CustomTooltip />} cursor={{fill:'#f1f5f9'}} />
                            <Bar dataKey="value" radius={[6,6,0,0]} maxBarSize={60}>
                              {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      ) : chart_type === 'line' ? (
                        <ResponsiveContainer width="100%" height={220}>
                          <LineChart data={data} margin={{top:8, right:16, left:4, bottom:8}}>
                            <XAxis dataKey="name" tick={{fontSize:10, fill:'#64748b'}} tickLine={false} />
                            <YAxis
                              tickFormatter={(v) => v >= 1000000 ? `${(v/1000000).toFixed(1)}jt` : `${(v/1000).toFixed(0)}k`}
                              tick={{fontSize:10, fill:'#64748b'}}
                              axisLine={false}
                              tickLine={false}
                              width={44}
                            />
                            <Tooltip content={<CustomTooltip />} />
                            <Line
                              type="monotone"
                              dataKey="value"
                              stroke="#3b82f6"
                              strokeWidth={2.5}
                              dot={{r:4, fill:'#3b82f6', strokeWidth:0}}
                              activeDot={{r:6, strokeWidth:0}}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      ) : (
                        <p className="text-sm text-gray-400 italic text-center py-4">Tipe grafik tidak dikenali.</p>
                      )}
                    </div>
                  </div>
                );
              }

              // --- Bubble Teks ---
              return (
                <div key={index} className={`p-3 rounded-2xl shadow-sm border max-w-[85%] ${isUser ? 'self-end bg-blue-100 border-blue-200 rounded-tr-none text-blue-900' : 'self-start bg-white border-gray-100 rounded-tl-none text-gray-800'}`}>
                  <p className="text-sm" dangerouslySetInnerHTML={{ __html: (msg.text || '').replace(/\*\*(.*?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br/>') }}></p>
                </div>
              );
            })}
            {isLoading && (
              <div className="self-start bg-white p-3 rounded-2xl rounded-tl-none shadow-sm border border-gray-100 max-w-[85%]">
                <p className="text-gray-500 text-sm italic">Sedang Berpikir...</p>
              </div>
            )}
          </div>
        </main>

        <footer className="bg-white p-3 border-t border-gray-200 flex flex-col">
          {/* Quick Action Chips */}
          <div className="flex space-x-2 overflow-x-auto pb-2 mb-1 scrollbar-hide">
            {[
              "📊 Tampilkan grafik pengeluaran",
              "📈 Kategori pengeluaran terbesar",
              "💸 Apa pengeluaran terbesarku?"
            ].map((chip, idx) => (
              <button
                key={idx}
                onClick={() => handleSendMessage(chip)}
                className="whitespace-nowrap px-3 py-1.5 bg-blue-50 text-blue-600 rounded-full text-xs font-medium border border-blue-100 hover:bg-blue-100 transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="flex items-center space-x-2">
            <input type="file" accept="image/*" ref={fileInputRef} onChange={handleImageUpload} className="hidden" />
            <button onClick={() => fileInputRef.current.click()} className="p-3 bg-gray-100 text-gray-600 rounded-full hover:bg-gray-200 transition-colors">
              <Camera size={20} />
            </button>
            <input 
              type="text" value={inputText} onChange={(e) => setInputText(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSendMessage()}
              placeholder={isRecording ? "Merekam suara..." : "Ketik pengeluaran..."} disabled={isRecording}
              className={`flex-1 rounded-full px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${isRecording ? 'bg-red-100 text-red-600 animate-pulse' : 'bg-gray-100'}`}
            />
            {inputText ? (
              <button onClick={handleSendMessage} className="p-3 bg-green-500 text-white rounded-full hover:bg-green-600 shadow-md">
                <Send size={20} />
              </button>
            ) : isRecording ? (
              <button onClick={stopRecording} className="p-3 bg-red-500 text-white rounded-full hover:bg-red-600 shadow-md animate-bounce">
                <Square size={20} fill="currentColor" />
              </button>
            ) : (
              <button onClick={startRecording} className="p-3 bg-blue-600 text-white rounded-full hover:bg-blue-700 shadow-md">
                <Mic size={20} />
              </button>
            )}
          </div>
        </footer>

      </div>
    </div>
  );
}

export default App;