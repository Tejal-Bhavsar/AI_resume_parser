import json
import hashlib
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from app.services.parser import DocumentParser
from app.services.llm import LLMService, ResumeSchema
from app.services.vector_store import VectorStoreManager

router = APIRouter(prefix="/resumes", tags=["resumes"])

# Dependencies
def get_llm_service():
    return LLMService()

def get_vector_store():
    return VectorStoreManager()

@router.post("/upload", response_model=ResumeSchema)
async def upload_resume(
    file: UploadFile = File(...),
    llm_service: LLMService = Depends(get_llm_service),
    vector_store: VectorStoreManager = Depends(get_vector_store)
):
    """
    Ingests a resume file (PDF/DOCX), parses the raw text, prompts the local LLM to 
    extract structured information, and indexes it into ChromaDB for semantic search.
    """
    # Read file content
    contents = await file.read()
    
    # 1. Parse text from PDF/DOCX
    try:
        raw_text = DocumentParser.parse_file(file.filename, contents)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Text extraction failed: {str(e)}")

    if not raw_text.strip():
        raise HTTPException(status_code=400, detail="The uploaded document contains no readable text.")

    # 2. Extract structured profile via local LLM (Ollama)
    try:
        structured_profile = await llm_service.parse_resume(raw_text)
    except Exception as e:
        raise HTTPException(
            status_code=500, 
            detail=f"AI parsing failed. Ensure local Ollama is running and your model is pulled. Error: {str(e)}"
        )

    # 3. Create a unique candidate ID based on email (or filename fallback if email is not found)
    email = structured_profile.email.strip() if structured_profile.email else ""
    if not email:
        # Fallback to md5 hash of candidate name or filename to keep it unique
        name_or_file = structured_profile.name or file.filename
        candidate_id = hashlib.md5(name_or_file.encode("utf-8")).hexdigest()
    else:
        candidate_id = hashlib.md5(email.lower().encode("utf-8")).hexdigest()

    # 4. Prepare metadata for ChromaDB
    metadata = {
        "candidate_id": candidate_id,
        "candidate_name": structured_profile.name or "Unknown Candidate",
        "candidate_email": email or "Unknown Email",
        "file_name": file.filename,
        # Store the complete structured resume as a JSON string so it can be retrieved instantly from the search results
        "structured_resume_json": json.dumps(structured_profile.model_dump())
    }

    # 5. Index chunks + metadata into ChromaDB
    try:
        vector_store.add_resume(candidate_id, raw_text, metadata)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to store resume in database: {str(e)}")

    return structured_profile


@router.get("/candidates")
def list_candidates(vector_store: VectorStoreManager = Depends(get_vector_store)):
    """Lists all candidate profiles currently parsed and indexed."""
    try:
        return vector_store.list_all_candidates()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to list candidates: {str(e)}")


@router.delete("/candidates/{candidate_id}")
def delete_candidate(
    candidate_id: str,
    vector_store: VectorStoreManager = Depends(get_vector_store)
):
    """Deletes a candidate's chunks and metadata from the vector store."""
    try:
        vector_store.delete_resume(candidate_id)
        return {"status": "success", "message": f"Candidate {candidate_id} deleted."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete candidate: {str(e)}")
