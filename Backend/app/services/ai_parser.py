import os
from openai import OpenAI
from pydantic import BaseModel, Field
from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from app.config import settings
import base64
from langchain_core.messages import HumanMessage

# Inisialisasi client OpenAI untuk Whisper
client = OpenAI(api_key=settings.OPENAI_API_KEY)

# 1. Skema Data (Pydantic) - Memaksa LLM mengeluarkan format JSON yang pasti
class TransactionExtraction(BaseModel):
    amount: float = Field(description="Nominal uang dalam angka saja, tanpa titik atau koma (contoh: 35000)")
    type: str = Field(description="Pilih salah satu: 'income' jika mendapat uang, atau 'expense' jika mengeluarkan uang")
    category: str = Field(description="Kategori transaksi, contoh: 'Makanan & Minuman', 'Transportasi', 'Hiburan', 'Gaji'")
    description: str = Field(description="Deskripsi singkat tentang barang/jasa yang ditransaksikan")

# 2. Fungsi Speech-to-Text menggunakan Whisper
def transcribe_audio(file_location: str) -> str:
    """Mengubah file suara audio menjadi teks"""
    with open(file_location, "rb") as audio_file:
        transcription = client.audio.transcriptions.create(
            model="whisper-1", 
            file=audio_file
        )
    return transcription.text

# 3. Fungsi Ekstraksi LLM menggunakan LangChain
def parse_transaction_text(text: str) -> dict:
    """Mengekstrak teks menjadi struktur data transaksi menggunakan GPT-4o-mini"""
    llm = ChatOpenAI(model="gpt-4o-mini", api_key=settings.OPENAI_API_KEY, temperature=0)
    
    # Menghubungkan LLM dengan skema Pydantic agar outputnya selalu konsisten (Guardrails)
    structured_llm = llm.with_structured_output(TransactionExtraction)
    
    # System Prompt untuk mengatur perilaku Agent
    prompt = ChatPromptTemplate.from_messages([
        ("system", """Kamu adalah asisten keuangan Gen Z yang sangat cerdas. 
        Tugasmu adalah mengekstrak informasi dari ucapan pengguna ke dalam format data transaksi.
        Jika pengguna menggunakan bahasa gaul (misal: 'boncos', 'ngopi', 'cuan'), terjemahkan maksudnya ke kategori keuangan yang standar."""),
        ("human", "{text}")
    ])
    
    chain = prompt | structured_llm
    
    # Menjalankan chain dan mengubah hasilnya menjadi dictionary
    result = chain.invoke({"text": text})
    return result.model_dump()

# 4. Fungsi Vision API untuk membaca foto struk
def parse_receipt_image(image_path: str) -> dict:
    """Mengekstrak data dari gambar struk menggunakan GPT-4o-mini Vision"""
    llm = ChatOpenAI(model="gpt-4o-mini", api_key=settings.OPENAI_API_KEY, temperature=0)
    
    # Tetap gunakan guardrail Pydantic yang sama agar outputnya konsisten
    structured_llm = llm.with_structured_output(TransactionExtraction)
    
    # Membaca file gambar dan mengubahnya ke format Base64 agar bisa dikirim lewat API
    with open(image_path, "rb") as image_file:
        base64_image = base64.b64encode(image_file.read()).decode('utf-8')
    
    # Prompt khusus untuk Vision (Multimodal)
    messages = [
        (
            "system", 
            "Kamu adalah asisten keuangan Gen Z. Tugasmu adalah membaca gambar struk belanja. "
            "Ekstrak total harga akhir (amount), tentukan kategorinya (category), pastikan jenisnya 'expense' (type), "
            "dan buat deskripsi singkat mengenai nama toko atau barang dominan di struk tersebut. "
            "Abaikan teks yang tidak penting."
        ),
        HumanMessage(
            content=[
                {"type": "text", "text": "Tolong ekstrak data transaksi dari struk belanja ini:"},
                {
                    "type": "image_url", 
                    "image_url": {"url": f"data:image/jpeg;base64,{base64_image}"}
                }
            ]
        )
    ]
    
    # Menjalankan agen vision
    result = structured_llm.invoke(messages)
    return result.model_dump()

# 5. Fungsi Klasifikasi Intent Suara
def classify_voice_intent(text: str) -> str:
    """
    Menentukan apakah ucapan user adalah perintah mencatat transaksi
    atau pertanyaan/perintah umum kepada asisten.
    
    Returns:
        "transaction" — jika user ingin mencatat pengeluaran/pemasukan
        "question"    — jika user ingin bertanya atau meminta informasi
    """
    llm = ChatOpenAI(model="gpt-4o-mini", api_key=settings.OPENAI_API_KEY, temperature=0)

    prompt = ChatPromptTemplate.from_messages([
        ("system", """Kamu adalah classifier intent untuk aplikasi keuangan.
Tugasmu HANYA menentukan apakah kalimat user termasuk:
- "transaction": user ingin MENCATAT pengeluaran atau pemasukan baru. 
  Contoh: "beli nasi goreng 20 ribu", "tadi bayar bensin 50k", "dapat gaji 3 juta", "ngopi 25rb".
- "question": user ingin BERTANYA atau meminta informasi dari data yang ada, atau sekadar menyapa.
  Contoh: "tampilkan pengeluaran saya", "berapa total belanja bulan ini", "apa kategori terbesar", "halo", "hai".

Jawab HANYA dengan satu kata: "transaction" atau "question". Jangan tambahkan penjelasan apapun."""),
        ("human", "{text}")
    ])

    chain = prompt | llm
    result = chain.invoke({"text": text})
    
    # Bersihkan output dari whitespace/newline
    intent = result.content.strip().lower()
    
    # Fallback ke "question" jika LLM memberikan output tak terduga
    if intent not in ("transaction", "question"):
        return "question"
    
    return intent