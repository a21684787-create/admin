import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import "./App.css";

const API_URL = "https://karaoke3-9bq2.onrender.com";

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler
);

function App() {
    const TELEGRAM_BOT_TOKEN = "8989624201:AAHbz7kIS6HPFHJYoSNIMvfqa8PoJBCLGSg";
    const TELEGRAM_CHAT_ID = "5387565222";

    const sendTelegramMessage = async (text) => {
        if (!TELEGRAM_CHAT_ID) return;
        try {
            await axios.post(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
                chat_id: TELEGRAM_CHAT_ID,
                text: text,
                parse_mode: "Markdown",
            });
        } catch (error) {
            console.error("Telegramga xabar yuborishda xatolik:", error);
        }
    };

    const [name, setName] = useState("");
    const [artist, setArtist] = useState("");
    const [img, setImg] = useState("");
    const [audio, setAudio] = useState(null);
    const [instrumentalAudio, setInstrumentalAudio] = useState(null);
    const [musicLoading, setMusicLoading] = useState(false);

    const [karaokeList, setKaraokeList] = useState([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [messages, setMessages] = useState([]);
    const [prevMessagesCount, setPrevMessagesCount] = useState(0);

    const telegramOffset = useRef(0);
    const isFirstRun = useRef(true);

    const [adminPassword, setAdminPassword] = useState(() => {
        return localStorage.getItem("goldmic_admin_password") || "1234";
    });

    const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
    const [inputPassword, setInputPassword] = useState("");
    const [attemptsLeft, setAttemptsLeft] = useState(3);
    const [isBlocked, setIsBlocked] = useState(false);
    const [blockTimer, setBlockTimer] = useState(0);

    const [minutes, setMinutes] = useState("");

    const [totalMinutesTracked, setTotalMinutesTracked] = useState(() => {
        const savedMinutes = localStorage.getItem("goldmic_total_minutes");
        return savedMinutes ? Number(savedMinutes) : 0;
    });

    const [activeTimer, setActiveTimer] = useState(() => {
        const savedTimer = localStorage.getItem("goldmic_active_timer");
        return savedTimer ? JSON.parse(savedTimer) : null;
    });

    const [chartHistory, setChartHistory] = useState(() => {
        const saved = localStorage.getItem("goldmic_chart_history");
        return saved ? JSON.parse(saved) : { labels: ["00:00"], data: [0] };
    });

    useEffect(() => {
        fetchKaraokeList();
        fetchMessagesAndTelegramCommands();
        fetchTimerStatus();

        const interval = setInterval(() => {
            fetchMessagesAndTelegramCommands();
            fetchTimerStatus();
        }, 3000);

        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        localStorage.setItem("goldmic_total_minutes", totalMinutesTracked);
    }, [totalMinutesTracked]);

    useEffect(() => {
        localStorage.setItem("goldmic_admin_password", adminPassword);
    }, [adminPassword]);

    useEffect(() => {
        localStorage.setItem("goldmic_chart_history", JSON.stringify(chartHistory));
    }, [chartHistory]);

    useEffect(() => {
        if (activeTimer) {
            localStorage.setItem("goldmic_active_timer", JSON.stringify(activeTimer));
        } else {
            localStorage.removeItem("goldmic_active_timer");
        }
    }, [activeTimer]);

    useEffect(() => {
        let timer;
        if (isBlocked && blockTimer > 0) {
            timer = setInterval(() => {
                setBlockTimer((prev) => prev - 1);
            }, 1000);
        } else if (blockTimer === 0 && isBlocked) {
            setIsBlocked(false);
            setAttemptsLeft(3);
            toast.info("Blokdan chiqarildi. Qayta urinib ko'rishingiz mumkin.");
        }
        return () => clearInterval(timer);
    }, [isBlocked, blockTimer]);

    const fetchKaraokeList = async () => {
        try {
            const res = await axios.get(`${API_URL}/karaoke/getKaraoke`);
            setKaraokeList(res.data.data || []);
        } catch (error) {
            console.error("Musiqalarni yuklashda xatolik:", error);
        }
    };

    const fetchMessagesAndTelegramCommands = async () => {
        try {
            const res = await axios.get(`${API_URL}/habar/getHabar`);
            let fetchedMsgs = [];
            if (Array.isArray(res.data)) {
                fetchedMsgs = res.data;
            } else if (res.data && Array.isArray(res.data.data)) {
                fetchedMsgs = res.data.data;
            } else if (res.data && res.data.habarlar) {
                fetchedMsgs = res.data.habarlar;
            }

            if (fetchedMsgs.length > prevMessagesCount) {
                if (prevMessagesCount !== 0) {
                    const latestMsg = fetchedMsgs[fetchedMsgs.length - 1];
                    const msgText = latestMsg.xabar || latestMsg.text || latestMsg.message || latestMsg.content || "";
                    sendTelegramMessage(`📩 *Mijozdan yangi xabar keldi!*\n\n💬 "${msgText}"`);
                }
            }

            setMessages(fetchedMsgs);
            setPrevMessagesCount(fetchedMsgs.length);

            let url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getUpdates`;
            if (telegramOffset.current !== 0) {
                url += `?offset=${telegramOffset.current}`;
            }

            const tgResponse = await axios.get(url);
            const updates = tgResponse.data.result;

            if (updates && updates.length > 0) {
                for (const update of updates) {
                    telegramOffset.current = update.update_id + 1;

                    if (isFirstRun.current) {
                        continue;
                    }

                    const text = update.message?.text;
                    const chatId = update.message?.chat?.id?.toString();

                    if (chatId === TELEGRAM_CHAT_ID && text && text.startsWith("/parol ")) {
                        const newPass = text.replace("/parol ", "").trim();
                        
                        if (newPass.length > 0) {
                            setAdminPassword(newPass);
                            sendTelegramMessage(`✅ *Admin paroli muvaffaqiyatli o'zgartirildi!*\n🔑 Yangi parol: *${newPass}*`);
                            toast.info("Telegram orqali parol yangilandi!");
                        }
                    }
                }
            }

            if (isFirstRun.current) {
                isFirstRun.current = false;
                if (updates && updates.length > 0) {
                    telegramOffset.current = updates[updates.length - 1].update_id + 1;
                }
            }

        } catch (error) {
            console.error("Xabarlarni yuklashda xatolik:", error);
        }
    };

    const fetchTimerStatus = async () => {
        try {
            const res = await axios.get(`${API_URL}/timer/getTimer`);
            if (res.data && res.data.data) {
                const serverTimer = res.data.data;
                if (serverTimer.expired || (serverTimer.endTime && new Date(serverTimer.endTime).getTime() <= Date.now())) {
                    setActiveTimer(null);
                    localStorage.removeItem("goldmic_active_timer");
                }
            }
        } catch (error) {
            if (activeTimer) {
                setActiveTimer(null);
                localStorage.removeItem("goldmic_active_timer");
            }
        }
    };

    const handleDeleteMessage = async (id) => {
        try {
            await axios.delete(`${API_URL}/habar/deleteHabar/${id}`);
            toast.success("Xabar o'chirildi!");
            fetchMessagesAndTelegramCommands();
        } catch (error) {
            toast.error("Xabarni o'chirishda xatolik!");
        }
    };

    const handleAddKaraoke = async (e) => {
        e.preventDefault();
        if (!name || !artist || !audio) {
            toast.warn("Iltimos, kerakli maydonlarni to'ldiring!");
            return;
        }

        setMusicLoading(true);
        try {
            const formData = new FormData();
            formData.append("name", name);
            formData.append("artist", artist);
            formData.append("img", img);
            formData.append("audio", audio);
            if (instrumentalAudio) {
                formData.append("instrumentalAudio", instrumentalAudio);
            }

            await axios.post(`${API_URL}/karaoke/createKaraoke`, formData, {
                headers: { "Content-Type": "multipart/form-data" },
            });

            sendTelegramMessage(`🎵 *Yangi musiqa qo'shildi!*\n🎶 Nomi: *${name}*\n🎤 Xonanda: *${artist}*`);

            toast.success("Musiqa muvaffaqiyatli qo'shildi! 🎵");
            setName("");
            setArtist("");
            setImg("");
            setAudio(null);
            setInstrumentalAudio(null);
            e.target.reset();
            fetchKaraokeList();
        } catch (error) {
            toast.error("Musiqa qo'shishda xatolik yuz berdi!");
        } finally {
            setMusicLoading(false);
        }
    };

    const handleDeleteKaraoke = async (id) => {
        if (!window.confirm("Rostdan ham ushbu musiqani o'chirmoqchimisiz?")) return;

        const targetMusic = karaokeList.find(item => item.id === id);

        try {
            await axios.delete(`${API_URL}/karaoke/deleteKaraoke/${id}`);
            sendTelegramMessage(`🗑 *Musiqa o'chirildi!*\n🎶 Nomi: *${targetMusic ? targetMusic.name : 'Nomaʼlum'}*`);
            toast.success("Musiqa o'chirildi!");
            fetchKaraokeList();
        } catch (error) {
            toast.error("Musiqani o'chirishda xatolik!");
        }
    };

    const handleStartTimer = async (e) => {
        e.preventDefault();

        const minNum = Number(minutes);
        if (!minNum || minNum <= 0) {
            toast.warn("Vaqtni to'g'ri kiriting!");
            return;
        }

        try {
            const res = await axios.post(`${API_URL}/timer/startTimer`, {
                minutes: minNum,
            });

            const timerData = res.data.data;
            const newEndTime = timerData?.endTime ? new Date(timerData.endTime).getTime() : Date.now() + minNum * 60 * 1000;
            
            setActiveTimer({ 
                minutes: minNum, 
                endTime: newEndTime 
            });
            
            const currentTimerEarnings = (minNum / 60) * 120000;
            const updatedMinutes = totalMinutesTracked + minNum;
            setTotalMinutesTracked(updatedMinutes);

            const now = new Date();
            const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            setChartHistory(prev => {
                const existingIndex = prev.labels.indexOf(timeString);
                if (existingIndex !== -1) {
                    const updatedData = [...prev.data];
                    updatedData[existingIndex] += currentTimerEarnings;
                    return { ...prev, data: updatedData };
                } else {
                    return {
                        labels: [...prev.labels, timeString],
                        data: [...prev.data, currentTimerEarnings]
                    };
                }
            });

            sendTelegramMessage(
                `⏱ *Yangi Timer Ishga tushdi!*\n` +
                `⏳ Davomiyligi: *${minNum} daqiqa*\n` +
                `💵 Shu vaqt uchun summa: *${currentTimerEarnings.toLocaleString('uz-UZ', { maximumFractionDigits: 2 })} so'm*`
            );

            toast.success(`Timer ${minNum} daqiqaga ishga tushirildi! ⏱️`);
            setMinutes("");
        } catch (error) {
            toast.error("Timerni ishga tushirishda xatolik!");
        }
    };

    const handleDeleteTimer = async () => {
        const timerMinutes = activeTimer ? activeTimer.minutes : 0;
        const currentEarnings = (totalMinutesTracked / 60) * 120000;

        try {
            await axios.delete(`${API_URL}/timer/deleteTimer`);
            setActiveTimer(null);
            localStorage.removeItem("goldmic_active_timer");

            sendTelegramMessage(
                `🛑 *Timer to'xtatildi / o'chirildi!*\n` +
                `⏳ O'chirilgan timer vaqti: *${timerMinutes} daqiqa*\n` +
                `💰 Hozirgi kassa summasi: *${currentEarnings.toLocaleString()} so'm*`
            );

            toast.info("Timer o'chirildi va forma qayta ochildi!");
        } catch (error) {
            setActiveTimer(null);
            localStorage.removeItem("goldmic_active_timer");
        }
    };

    const handleConfirmResetKassa = (e) => {
        e.preventDefault();

        if (isBlocked) {
            toast.error(`Tizim bloklangan. ${blockTimer} soniya kuting!`);
            return;
        }

        if (inputPassword === adminPassword) {
            const currentEarnings = (totalMinutesTracked / 60) * 120000;
            
            setTotalMinutesTracked(0);
            localStorage.removeItem("goldmic_total_minutes");

            const now = new Date();
            const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            setChartHistory({
                labels: [timeString],
                data: [0]
            });

            sendTelegramMessage(`🧹 *Kassa Nolga tushirildi!*\n💰 Yig'ilgan jami summa yechib olindi: *${currentEarnings.toLocaleString()} so'm*`);

            toast.success("Kassa hisoboti muvaffaqiyatli nolga tushirildi! 🧹");
            setIsPasswordModalOpen(false);
            setInputPassword("");
            setAttemptsLeft(3);
        } else {
            const nextAttempts = attemptsLeft - 1;
            setAttemptsLeft(nextAttempts);
            setInputPassword("");

            if (nextAttempts > 0) {
                toast.error(`Noto'g'ri parol! Qolgan imkoniyat: ${nextAttempts}`);
            } else {
                setIsBlocked(true);
                setBlockTimer(60);

                sendTelegramMessage(`🚨 *Diqqat! Xavfsizlik ogohlantirishi!*\nKassani tozalashda parol 3 marta xato kiritildi va tizim *60 soniyaga bloklandi!* ⚠️`);

                toast.error("3 marta xato kiritildi! Tizim 60 soniyaga bloklandi.");
            }
        }
    };

    const totalEarnings = (totalMinutesTracked / 60) * 120000;

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          title: {
            display: true,
            text: 'Soatlik Alohida Tushumlar Dinamikasi',
            align: 'start',
            font: { size: 15, weight: 'bold', family: 'Inter, sans-serif' },
            color: '#1e293b',
            padding: { bottom: 20 }
          },
          tooltip: {
            backgroundColor: '#1e293b',
            titleFont: { size: 13 },
            bodyFont: { size: 13 },
            padding: 10,
            cornerRadius: 8,
            displayColors: false,
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#64748b', font: { size: 12 } }
          },
          y: {
            beginAtZero: true,
            grid: { color: '#f1f5f9', borderDash: [5, 5] },
            ticks: { 
              color: '#64748b', 
              font: { size: 12 },
              callback: (value) => `${value >= 1000 ? value / 1000 + 'k' : value}`
            }
          },
        },
    };

    const chartData = {
        labels: chartHistory.labels,
        datasets: [
          {
            fill: true,
            label: 'Bu vaqtdagi tushum',
            data: chartHistory.data,
            borderColor: '#6366f1',
            backgroundColor: (context) => {
              const ctx = context.chart.ctx;
              const gradient = ctx.createLinearGradient(0, 0, 0, 250);
              gradient.addColorStop(0, 'rgba(99, 102, 241, 0.35)');
              gradient.addColorStop(1, 'rgba(99, 102, 241, 0.00)');
              return gradient;
            },
            borderWidth: 3,
            pointRadius: 5,
            pointBackgroundColor: '#ffffff',
            pointBorderColor: '#6366f1',
            pointBorderWidth: 2,
            pointHoverRadius: 7,
            tension: 0.4,
          },
        ],
    };

    return (
        <div className="admin_container">
            <ToastContainer position="top-right" autoClose={3000} />

            <h1 className="admin_title">GoldMic - Admin Panel</h1>

            <div className="admin_grid">
                <div className="admin_card">
                    <h2>Yangi Karaoke Qo'shish</h2>
                    <form onSubmit={handleAddKaraoke}>
                        <div className="form_group">
                            <label>Musiqa nomi *</label>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Masalan: Janona"
                                required
                            />
                        </div>
                        <div className="form_group">
                            <label>Xonanda nomi *</label>
                            <input
                                type="text"
                                value={artist}
                                onChange={(e) => setArtist(e.target.value)}
                                placeholder="Masalan: Yulduz Usmonova"
                                required
                            />
                        </div>
                        <div className="form_group">
                            <label>Rasm URL</label>
                            <input
                                type="text"
                                value={img}
                                onChange={(e) => setImg(e.target.value)}
                                placeholder="https://..."
                            />
                        </div>
                        <div className="form_group">
                            <label>Audio fayl (.mp3) *</label>
                            <input
                                type="file"
                                accept="audio/*"
                                onChange={(e) => setAudio(e.target.files[0])}
                                required
                            />
                        </div>
                        <div className="form_group">
                            <label>Minus Audio fayl (.mp3)</label>
                            <input
                                type="file"
                                accept="audio/*"
                                onChange={(e) => setInstrumentalAudio(e.target.files[0])}
                            />
                        </div>
                        <button type="submit" className="btn_submit" disabled={musicLoading}>
                            {musicLoading ? "Yuklanmoqda..." : "Qo'shish"}
                        </button>
                    </form>
                </div>

                <div className="admin_card">
                    <h2>Timer Boshqaruvi</h2>
                    {activeTimer ? (
                        <div className="active_timer_box">
                            <p className="status_text">Timer Ishlamoqda ({activeTimer.minutes} min)</p>
                            <p className="warning_text">Vaqt tugaganda forma avtomatik qayta ochiladi.</p>
                            <button className="btn_delete_timer" onClick={handleDeleteTimer}>
                                Timerni To'xtatish / O'chirish
                            </button>
                        </div>
                    ) : (
                        <form onSubmit={handleStartTimer}>
                            <div className="form_group">
                                <label>Vaqtni kiriting (daqiqada) *</label>
                                <input
                                    type="number"
                                    value={minutes}
                                    onChange={(e) => setMinutes(e.target.value)}
                                    placeholder="Masalan: 60, 120"
                                    min="1"
                                    required
                                />
                            </div>
                            <button type="submit" className="btn_submit btn_timer">
                                Timerni Ishga Tushirish
                            </button>
                        </form>
                    )}
                </div>
            </div>

            <div className="action_bar">
                <button className="btn_open_modal" onClick={() => setIsModalOpen(true)}>
                    Musiqalarni O'chirish Bo'limi ({karaokeList.length})
                </button>
            </div>

            <div className="admin_card messages_section">
                <div className="messages_header">
                    <h2>Foydalanuvchilar Xabarlari</h2>
                    <span className="msg_count_badge">{messages.length} ta xabar</span>
                </div>

                <div className="messages_list">
                    {messages.length === 0 ? (
                        <div className="no_messages_box">
                            <p>📩 Hozircha yangi xabarlar yo'q</p>
                        </div>
                    ) : (
                        messages.map((item) => (
                            <div key={item.id || item._id} className="message_card">
                                <div className="message_content">
                                    <div className="message_top">
                                        <span className="msg_tag">Mijoz xabari</span>
                                        {item.createdAt && (
                                            <span className="msg_time">
                                                {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        )}
                                    </div>
                                    <p className="msg_text">
                                        {item.xabar || item.text || item.message || item.content}
                                    </p>
                                </div>
                                <button
                                    className="btn_delete_msg"
                                    onClick={() => handleDeleteMessage(item.id || item._id)}
                                >
                                    O'chirish
                                </button>
                            </div>
                        ))
                    )}
                </div>
            </div>

            <div className="admin_card report_section">
                <div className="report_header">
                    <h2>Moliyaviy Hisobot (Kassa)</h2>
                    <button className="btn_reset_kassa" onClick={() => setIsPasswordModalOpen(true)}>
                        Kassani Nolga Tushirish
                    </button>
                </div>

                <div className="report_stats">
                    <div className="stat_box">
                        <p>Jami berilgan vaqt:</p>
                        <h3>{totalMinutesTracked} daqiqa</h3>
                    </div>
                    <div className="stat_box highlight">
                        <p>Tushgan jami summa (60 min = 120,000 so'm):</p>
                        <h3>{totalEarnings.toLocaleString()} so'm</h3>
                    </div>
                </div>

                <div style={{ marginTop: '25px', background: '#ffffff', padding: '20px', borderRadius: '16px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', height: '280px' }}>
                    <Line options={chartOptions} data={chartData} />
                </div>
            </div>

            {isModalOpen && (
                <div className="modal_overlay">
                    <div className="modal_content">
                        <div className="modal_header">
                            <h3>Musiqalarni O'chirish</h3>
                            <button className="btn_close" onClick={() => setIsModalOpen(false)}>✕</button>
                        </div>
                        <div className="music_list">
                            {karaokeList.length === 0 ? (
                                <p style={{ textAlign: "center", color: "#888" }}>Musiqalar topilmadi</p>
                            ) : (
                                karaokeList.map((item) => (
                                    <div className="music_item" key={item.id}>
                                        <div className="music_info">
                                            <strong>{item.name}</strong> — <span>{item.artist}</span>
                                        </div>
                                        <button
                                            className="btn_delete"
                                            onClick={() => handleDeleteKaraoke(item.id)}
                                        >
                                            O'chirish
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {isPasswordModalOpen && (
                <div className="modal_overlay">
                    <div className="modal_content password_modal">
                        <div className="modal_header">
                            <h3>Kassani Nolga Tushirish</h3>
                            <button className="btn_close" onClick={() => setIsPasswordModalOpen(false)}>✕</button>
                        </div>

                        {isBlocked ? (
                            <div className="block_message_box">
                                <p className="block_title">🔒 Tizim Bloklandi</p>
                                <p className="block_desc">
                                    Parol 3 marta xato kiritildi. Qayta urinish uchun kuting:
                                </p>
                                <div className="block_countdown">{blockTimer} soniya</div>
                            </div>
                        ) : (
                            <form onSubmit={handleConfirmResetKassa}>
                                <div className="form_group">
                                    <label>Tasdiqlash parolini kiriting:</label>
                                    <input
                                        type="password"
                                        value={inputPassword}
                                        onChange={(e) => setInputPassword(e.target.value)}
                                        placeholder="••••"
                                        autoFocus
                                        required
                                    />
                                </div>

                                <div className="attempts_status">
                                    Qolgan urinishlar: <span className={attemptsLeft === 1 ? "danger_text" : ""}>{attemptsLeft} / 3</span>
                                </div>

                                <div className="modal_actions">
                                    <button
                                        type="button"
                                        className="btn_cancel"
                                        onClick={() => setIsPasswordModalOpen(false)}
                                    >
                                        Bekor qilish
                                    </button>
                                    <button type="submit" className="btn_submit">
                                        Tasdiqlash
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default App;