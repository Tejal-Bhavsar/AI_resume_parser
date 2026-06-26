from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )
    
    API_V1_STR: str = "/api/v1"
    PROJECT_NAME: str = "AI Resume Parser"
    
    CHROMA_DB_DIR: str = "./chroma_db"
    OLLAMA_API_BASE: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "llama3"

settings = Settings()
