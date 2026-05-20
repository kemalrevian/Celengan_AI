from langchain_community.utilities.sql_database import SQLDatabase
from langchain_openai import ChatOpenAI
from langchain_community.agent_toolkits import create_sql_agent
from app.config import settings
import re
import json

def extract_chart_json(text: str) -> dict | None:
    """
    Mencoba mengekstrak JSON chart dari output LLM.
    Menangani kasus LLM menambahkan teks/markdown di sekitar JSON.
    """
    # Coba parse langsung dulu
    try:
        parsed = json.loads(text.strip())
        if parsed.get("type") == "chart":
            return parsed
    except Exception:
        pass

    # Coba ekstrak dari markdown code block ```json ... ```
    match = re.search(r'```(?:json)?\s*(\{.*?\})\s*```', text, re.DOTALL)
    if match:
        try:
            parsed = json.loads(match.group(1))
            if parsed.get("type") == "chart":
                return parsed
        except Exception:
            pass

    # Coba ekstrak JSON object manapun dari teks
    match = re.search(r'\{[^{}]*"type"\s*:\s*"chart".*?\}', text, re.DOTALL)
    if match:
        try:
            return json.loads(match.group(0))
        except Exception:
            pass

    return None

def ask_financial_assistant(user_message: str, user_id: int, history: list = None) -> str | dict:
    """
    Fungsi ini menerjemahkan bahasa manusia menjadi query SQL, 
    mengeksekusinya ke database, dan merangkai jawabannya.
    Return: string (teks biasa) atau dict (data chart)
    """
    # 1. Hubungkan LangChain ke database SQLite kita
    db_uri = f"sqlite:///{settings.DATABASE_URL}"
    db = SQLDatabase.from_uri(db_uri)
    
    # 2. Siapkan LLM-nya
    llm = ChatOpenAI(model="gpt-4o-mini", api_key=settings.OPENAI_API_KEY, temperature=0)
    
    # 3. Buat Agen SQL otonom
    agent_executor = create_sql_agent(
        llm=llm, 
        db=db, 
        agent_type="openai-tools", 
        verbose=True
    )
    
    # 4. Format history
    history_text = ""
    if history:
        history_text = "Riwayat percakapan sebelumnya:\n"
        for msg in history:
            role = "AI" if msg.get("role") == "ai" else "User"
            history_text += f"[{role}]: {msg.get('content')}\n"
        history_text += "\n"

    # 5. Berikan instruksi persona (System Prompt)
    prompt = f"""
    Kamu adalah Celengan.ai, asisten keuangan pribadi yang asik untuk Gen Z. 
    Kamu memiliki akses ke database SQLite dengan tabel 'transactions' dan 'budgets'.
    
    {history_text}Pertanyaan user saat ini: "{user_message}"
    
    Kamu SEDANG MELAYANI USER DENGAN ID = {user_id}. 
    
    ATURAN SANGAT PENTING:
    1. SETIAP KALI KAMU MELAKUKAN QUERY SELECT, KAMU WAJIB MENGGUNAKAN 'WHERE user_id = {user_id}'.
    2. SETIAP KALI KAMU MELAKUKAN INSERT/UPDATE/DELETE, PASTIKAN SELALU MENGGUNAKAN KONDISI 'user_id = {user_id}'.
    3. JANGAN PERNAH MEMBACA/MENGUBAH DATA USER LAIN.
    4. Jika user meminta REVISI (UPDATE) atau HAPUS (DELETE) data transaksi mereka, KAMU DIIZINKAN dan HARUS mengeksekusi query UPDATE atau DELETE ke tabel sesuai permintaannya. JANGAN malah menyarankan untuk membuat data baru.
    5. Jika user HANYA menyapa (halo, hai), berterima kasih (terima kasih, makasih, thanks), atau sekadar basa-basi, JANGAN lakukan query SQL apa pun. JANGAN menyebutkan hal-hal teknis seperti tabel atau database. Langsung balas dengan santai dan ramah.
    6. JANGAN PERNAH membocorkan nama tabel, struktur database, kolom, atau logikamu kepada user dalam keadaan apapun (meskipun user bertanya).
    7. Jika user meminta mencatat pengeluaran/pemasukan, buat query INSERT, lalu beritahu bahwa data sudah dicatat.
    8. Jika user bertanya hitungan, buat query SELECT dan jawab menggunakan bahasa Indonesia yang santai dan gaul (pakai kata lu/gua).
    9. PENTING TENTANG KOLOM TYPE: Kolom 'type' pada tabel 'transactions' berisi 'expense' untuk pengeluaran dan 'income' untuk pemasukan (seperti gaji). Jika user menanyakan "pengeluaran", WAJIB filter dengan `type = 'expense'`. Jika bertanya "pemasukan", filter dengan `type = 'income'`.
    
    ATURAN FORMAT OUTPUT (WAJIB DIIKUTI):
    5. Untuk kolom 'created_at' di database, gunakan fungsi SQL DATE(created_at) agar hanya mengambil tanggal saja (format: YYYY-MM-DD), JANGAN tampilkan jam/waktu sama sekali.
    6. Saat menampilkan tanggal, ubah format YYYY-MM-DD menjadi format Indonesia yang mudah dibaca, contoh: "19 Mei 2026".
    7. Saat menampilkan daftar transaksi, gunakan format list bernomor yang rapi seperti ini:
       1. [Deskripsi] - Rp [jumlah diformat titik ribuan] ([Kategori]) | [Tanggal]
    8. Tampilkan nominal uang dengan format ribuan (contoh: Rp 30.000, bukan Rp 30000).
    9. Gunakan emoji yang relevan agar jawaban terasa hidup (💸 untuk pengeluaran, 💰 untuk pemasukan, 📊 untuk total/laporan).
    10. Akhiri jawaban dengan kalimat penutup yang ramah dan singkat.

    ATURAN KHUSUS GRAFIK (SANGAT PENTING):
    11. Jika user meminta GRAFIK, CHART, VISUALISASI, DIAGRAM, atau DIAGRAM LINGKARAN/BATANG,
        jangan jawab dengan teks biasa sama sekali.
        Kembalikan HANYA satu JSON object (tanpa teks lain, tanpa markdown) dengan format:
        {{"type":"chart","chart_type":"pie","title":"judul grafik","data":[{{"name":"Kategori","value":50000}}]}}
    12. Pilih chart_type yang sesuai:
        - "pie"  → distribusi per kategori (contoh: pengeluaran per kategori)
        - "bar"  → perbandingan antar waktu atau kategori (contoh: pengeluaran per bulan)
        - "line" → tren dari waktu ke waktu (contoh: tren pengeluaran 6 bulan)
    13. Field "value" HARUS berupa angka (integer/float), bukan string.
    14. Jika data kosong, kembalikan JSON dengan data array kosong: {{"type":"chart","chart_type":"pie","title":"...","data":[]}}
    """
    
    # 5. Jalankan agen dan ambil jawabannya
    response = agent_executor.invoke({"input": prompt})
    raw_output = response["output"]

    # 6. Cek apakah output mengandung data chart
    chart_data = extract_chart_json(raw_output)
    if chart_data:
        return chart_data  # return dict untuk chart

    return raw_output  # return string untuk teks biasa