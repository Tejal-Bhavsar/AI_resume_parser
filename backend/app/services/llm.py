import json
import httpx
from typing import List, Optional
from pydantic import BaseModel, Field
from app.core.config import settings

# --- Pydantic Schemas for Validation & Output Formatting ---

class EducationItem(BaseModel):
    school: str = Field(description="Name of the university, college, or school")
    degree: Optional[str] = Field(None, description="Degree obtained, e.g., B.S., M.S., Ph.D.")
    field_of_study: Optional[str] = Field(None, description="Major or field of study, e.g., Computer Science")
    graduation_year: Optional[str] = Field(None, description="Graduation year or dates attended")

class ExperienceItem(BaseModel):
    company: str = Field(description="Name of the company or organization")
    role: str = Field(description="Job title or role")
    start_date: Optional[str] = Field(None, description="Start date of employment")
    end_date: Optional[str] = Field(None, description="End date of employment or 'Present'")
    description: Optional[str] = Field(None, description="Key responsibilities and achievements")
    technologies: List[str] = Field(default_factory=list, description="Technologies, programming languages, or tools used in this role")

class ProjectItem(BaseModel):
    title: str = Field(description="Title of the project")
    description: Optional[str] = Field(None, description="Summary of the project, goal, and achievements")
    technologies: List[str] = Field(default_factory=list, description="Technologies or programming languages used in this project")

class ResumeSchema(BaseModel):
    name: str = Field(description="Candidate's full name")
    email: str = Field(description="Candidate's email address")
    phone: Optional[str] = Field(None, description="Candidate's phone number")
    skills: List[str] = Field(default_factory=list, description="Key technical and professional skills")
    education: List[EducationItem] = Field(default_factory=list, description="Candidate's academic history")
    experience: List[ExperienceItem] = Field(default_factory=list, description="Candidate's work history")
    projects: List[ProjectItem] = Field(default_factory=list, description="Candidate's projects")


class JobMatchSchema(BaseModel):
    match_score: int = Field(description="Overall fit score from 0 to 100")
    matching_skills: List[str] = Field(description="Skills required by the JD that the candidate possesses")
    missing_skills: List[str] = Field(description="Key skills/requirements from the JD that the candidate lacks")
    fit_summary: str = Field(description="2-3 sentence analysis explaining candidate's fit")
    recommendation: str = Field(description="Actionable recommendation: Strong Match, Good Match, Partial Match, or No Match")


# --- LLM Client Integration ---

class LLMService:
    def __init__(self):
        self.api_base = settings.OLLAMA_API_BASE
        self.model = settings.OLLAMA_MODEL

    async def _query_ollama(self, system_prompt: str, user_prompt: str) -> str:
        """Helper to make an asynchronous POST request to the local Ollama chat API."""
        url = f"{self.api_base}/api/chat"
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            "format": "json",
            "stream": False,
            "options": {
                "temperature": 0.1  # Low temperature for deterministic schema-conforming parsing
            }
        }
        
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(url, json=payload)
                response.raise_for_status()
                result = response.json()
                return result["message"]["content"]
        except httpx.HTTPStatusError as e:
            raise RuntimeError(f"Ollama server returned error status code: {e.response.status_code}")
        except httpx.RequestError as e:
            raise RuntimeError(f"Failed to connect to Ollama at {self.api_base}. Ensure Ollama is running. Error: {str(e)}")

    async def parse_resume(self, raw_text: str) -> ResumeSchema:
        """Parses raw resume text into structured ResumeSchema JSON using Ollama."""
        schema_json = json.dumps(ResumeSchema.model_json_schema(), indent=2)
        
        system_prompt = (
            "You are an expert recruitment assistant specializing in parsing resumes into structured formats.\n"
            "Analyze the provided resume text and extract the details corresponding to the target JSON schema.\n"
            "Return ONLY a valid JSON object matching the schema below. Do not wrap in markdown or add explanations.\n\n"
            f"JSON Target Schema:\n{schema_json}"
        )
        
        user_prompt = f"Resume Text to Parse:\n\n{raw_text}"
        
        response_text = await self._query_ollama(system_prompt, user_prompt)
        
        # Parse and validate using Pydantic
        try:
            parsed_data = json.loads(response_text)
            return ResumeSchema.model_validate(parsed_data)
        except (json.JSONDecodeError, ValueError) as e:
            # Fallback parsing in case schema is slightly misaligned
            # We can log this, but let's try to return what we have or raise
            raise ValueError(f"LLM returned invalid JSON schema: {str(e)}. Raw response: {response_text}")

    async def match_candidate(self, candidate_name: str, skills: List[str], resume_chunks: List[str], job_description: str) -> JobMatchSchema:
        """Evaluates a candidate's resume content against a job description using RAG context."""
        schema_json = json.dumps(JobMatchSchema.model_json_schema(), indent=2)
        
        context = "\n---\n".join(resume_chunks)
        
        system_prompt = (
            "You are a professional HR recruiter and technical screener.\n"
            "Evaluate the candidate's alignment with the provided Job Description based ONLY on the retrieved resume chunks (context) and listed candidate skills.\n"
            "Construct a structured assessment matching the JSON schema below. Be objective and critical. If skills are missing, list them.\n"
            "Return ONLY a valid JSON object matching the schema below. Do not add markdown backticks or text outside the JSON.\n\n"
            f"JSON Target Schema:\n{schema_json}"
        )
        
        user_prompt = (
            f"Candidate Name: {candidate_name}\n"
            f"Key Extracted Skills: {', '.join(skills)}\n\n"
            f"Retrieved Resume Content (RAG Context):\n{context}\n\n"
            f"Job Description:\n{job_description}"
        )
        
        response_text = await self._query_ollama(system_prompt, user_prompt)
        
        try:
            parsed_data = json.loads(response_text)
            return JobMatchSchema.model_validate(parsed_data)
        except (json.JSONDecodeError, ValueError) as e:
            raise ValueError(f"LLM returned invalid match assessment: {str(e)}. Raw response: {response_text}")
