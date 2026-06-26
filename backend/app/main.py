from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.routes.parser import router as parser_router
from app.routes.search import router as search_router

app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    description="API for parsing resumes and querying them using semantic search and local LLM logic"
)

# CORS configuration
# Allow all origins for local development, can be configured in production
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routes
app.include_router(parser_router, prefix=settings.API_V1_STR)
app.include_router(search_router, prefix=settings.API_V1_STR)

@app.get("/")
def read_root():
    return {
        "message": f"Welcome to the {settings.PROJECT_NAME} API.",
        "documentation": "/docs"
    }

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "llm_provider": "Ollama",
        "model": settings.OLLAMA_MODEL
    }
