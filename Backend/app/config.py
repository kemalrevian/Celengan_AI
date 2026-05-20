import os
from dotenv import load_dotenv

# Memuat file .env
load_dotenv()

class Settings:
    PROJECT_NAME: str = "Celengan.ai API"
    DATABASE_URL: str = os.getenv("DATABASE_URL", "Celengan_AI_database.db")
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")

settings = Settings()