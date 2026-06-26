import httpx
import json
from app.services.vector_store import VectorStoreManager
from app.core.config import settings

def test_services():
    print("=== AI RESUME PARSER DIAGNOSTICS ===")
    
    # 1. Test ChromaDB Integration
    print("\n1. Testing ChromaDB Local Store...")
    try:
        store = VectorStoreManager()
        # Add a dummy candidate
        cand_id = "test_candidate_123"
        dummy_text = "John Doe is a Senior Software Engineer with 5 years of Python experience, specialized in FastAPI and Docker."
        dummy_metadata = {
            "candidate_id": cand_id,
            "candidate_name": "John Doe",
            "candidate_email": "john.doe@example.com",
            "file_name": "john_doe_resume.pdf",
            "structured_resume_json": json.dumps({
                "name": "John Doe",
                "email": "john.doe@example.com",
                "phone": "123-456-7890",
                "skills": ["Python", "FastAPI", "Docker"],
                "education": [],
                "experience": [],
                "projects": []
            })
        }
        
        store.add_resume(cand_id, dummy_text, dummy_metadata)
        print("   [OK] ChromaDB successfully indexed a test document.")
        
        # Test search
        results = store.search_resumes("FastAPI developer", limit=1)
        if len(results) > 0 and results[0]["candidate_id"] == cand_id:
            print(f"   [OK] ChromaDB semantic search returned candidate: {results[0]['candidate_name']} (score: {results[0]['best_score']})")
        else:
            print("   [WARNING] Semantic search did not return the expected candidate.")
            
        # Clean up
        store.delete_resume(cand_id)
        print("   [OK] ChromaDB test candidate cleaned up.")
    except Exception as e:
        print(f"   [FAIL] ChromaDB check failed: {str(e)}")

    # 2. Test Local Ollama Connection
    print("\n2. Testing local Ollama connection...")
    try:
        # Check Ollama base endpoint
        response = httpx.get(f"{settings.OLLAMA_API_BASE}/api/tags", timeout=5.0)
        if response.status_code == 200:
            models_data = response.json()
            models = [m["name"] for m in models_data.get("models", [])]
            print(f"   [OK] Ollama is running at {settings.OLLAMA_API_BASE}")
            print(f"   Available local LLM models: {models}")
            
            # Check if default model in settings is available
            default_model = settings.OLLAMA_MODEL
            # Note: Ollama tags can include ':latest', check exact or prefix
            model_installed = any(default_model in m for m in models)
            if model_installed:
                print(f"   [OK] Default model '{default_model}' is pulled and ready.")
            else:
                print(f"   [WARNING] Default model '{default_model}' is NOT pulled.")
                if models:
                    print(f"             To proceed, please change the model in backend/.env to one of the available models, e.g.:")
                    print(f"             OLLAMA_MODEL={models[0].split(':')[0]}")
                else:
                    print("             To proceed, run: ollama pull llama3 (or gemma2, llama3.1)")
        else:
            print(f"   [FAIL] Ollama responded with code: {response.status_code}")
    except Exception as e:
        print(f"   [FAIL] Could not connect to local Ollama at {settings.OLLAMA_API_BASE}.")
        print("          Please ensure Ollama is installed and running on your local machine.")

if __name__ == "__main__":
    test_services()
