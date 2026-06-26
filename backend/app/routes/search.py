import json
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Optional
from app.services.llm import LLMService, JobMatchSchema
from app.services.vector_store import VectorStoreManager

router = APIRouter(prefix="/search", tags=["search"])

# Request Schemas
class SearchRequest(BaseModel):
    query: str
    limit: Optional[int] = 10

class MatchRequest(BaseModel):
    candidate_id: str
    job_description: str

# Dependencies
def get_llm_service():
    return LLMService()

def get_vector_store():
    return VectorStoreManager()

@router.post("/query")
def semantic_search(
    request: SearchRequest,
    vector_store: VectorStoreManager = Depends(get_vector_store)
):
    """
    Performs a semantic similarity search across all resumes in the database.
    Returns unique candidates ranked by match quality.
    """
    if not request.query.strip():
        raise HTTPException(status_code=400, detail="Search query cannot be empty.")
        
    try:
        results = vector_store.search_resumes(request.query, limit=request.limit)
        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Semantic search failed: {str(e)}")


@router.post("/match", response_model=JobMatchSchema)
async def match_candidate_to_jd(
    request: MatchRequest,
    llm_service: LLMService = Depends(get_llm_service),
    vector_store: VectorStoreManager = Depends(get_vector_store)
):
    """
    Fetches chunks for a specific candidate, compiles the text context,
    and runs a local LLM assessment to evaluate fit against a Job Description.
    """
    if not request.job_description.strip():
        raise HTTPException(status_code=400, detail="Job description cannot be empty.")

    # 1. Retrieve all chunks for this candidate from ChromaDB
    try:
        # chroma collection.get allows filtering by metadata
        candidate_data = vector_store.collection.get(
            where={"candidate_id": request.candidate_id},
            include=["documents", "metadatas"]
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch candidate chunks: {str(e)}")

    if not candidate_data or not candidate_data["documents"]:
        raise HTTPException(
            status_code=404, 
            detail=f"Candidate with ID {request.candidate_id} not found in the search index."
        )

    # 2. Reconstruct resume chunks and extract metadata
    resume_chunks = candidate_data["documents"]
    first_metadata = candidate_data["metadatas"][0]
    
    candidate_name = first_metadata.get("candidate_name", "Unknown Candidate")
    
    # Extract skills list from structured_resume_json
    skills = []
    struct_json = first_metadata.get("structured_resume_json")
    if struct_json:
        try:
            profile = json.loads(struct_json)
            skills = profile.get("skills", [])
        except Exception:
            pass

    # 3. Call local Ollama LLM to assess candidate fit
    try:
        assessment = await llm_service.match_candidate(
            candidate_name=candidate_name,
            skills=skills,
            resume_chunks=resume_chunks,
            job_description=request.job_description
        )
        return assessment
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"AI matching failed. Ensure local Ollama is running and model is loaded. Error: {str(e)}"
        )
