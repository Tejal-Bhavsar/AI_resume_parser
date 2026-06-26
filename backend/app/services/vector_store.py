import json
import chromadb
from chromadb.utils import embedding_functions
from app.core.config import settings

class VectorStoreManager:
    def __init__(self):
        # Initialize the persistent client
        self.client = chromadb.PersistentClient(path=settings.CHROMA_DB_DIR)
        # Using ChromaDB's default embedding function, which runs local ONNX all-MiniLM-L6-v2
        self.embedding_function = embedding_functions.DefaultEmbeddingFunction()
        # Get or create the resumes collection
        self.collection = self.client.get_or_create_collection(
            name="resumes", 
            embedding_function=self.embedding_function
        )

    def _chunk_text(self, text: str, chunk_size: int = 800, chunk_overlap: int = 150) -> list[str]:
        """Splits text into overlapping chunks of approximate size."""
        chunks = []
        if not text.strip():
            return chunks
            
        # Clean double newlines and double spaces
        clean_text = " ".join(text.split())
        
        start = 0
        while start < len(clean_text):
            end = start + chunk_size
            chunk = clean_text[start:end]
            chunks.append(chunk)
            start += chunk_size - chunk_overlap
            
        return chunks

    def add_resume(self, candidate_id: str, raw_text: str, metadata: dict) -> None:
        """
        Chunks the resume text, generates embeddings, and adds them to ChromaDB.
        Deletes existing chunks for the candidate first to support overwrite.
        """
        # 1. Clean up any existing chunks for this candidate
        self.delete_resume(candidate_id)
        
        # 2. Chunk raw resume text
        chunks = self._chunk_text(raw_text)
        if not chunks:
            # Fallback if text is empty
            chunks = ["Empty Resume"]
            
        documents = []
        metadatas = []
        ids = []
        
        for idx, chunk in enumerate(chunks):
            documents.append(chunk)
            metadatas.append({
                **metadata,
                "chunk_index": idx,
                "total_chunks": len(chunks)
            })
            ids.append(f"{candidate_id}_chunk_{idx}")
            
        # 3. Add to Chroma collection
        self.collection.add(
            ids=ids,
            documents=documents,
            metadatas=metadatas
        )

    def delete_resume(self, candidate_id: str) -> None:
        """Deletes all chunks associated with a specific candidate ID."""
        try:
            # Delete by filtering on metadata 'candidate_id'
            self.collection.delete(where={"candidate_id": candidate_id})
        except Exception:
            # Collection might be empty, or query didn't match anything
            pass

    def search_resumes(self, query: str, limit: int = 10) -> list[dict]:
        """
        Queries ChromaDB for similar text chunks, groups the hits by candidate,
        and returns a sorted list of unique candidates with matching chunks.
        """
        results = self.collection.query(
            query_texts=[query],
            n_results=limit
        )
        
        if not results or not results["ids"] or not results["ids"][0]:
            return []
            
        grouped_results = {}
        
        ids = results["ids"][0]
        distances = results["distances"][0] if "distances" in results else [0.0] * len(ids)
        documents = results["documents"][0]
        metadatas = results["metadatas"][0]
        
        for idx in range(len(ids)):
            metadata = metadatas[idx]
            cand_id = metadata.get("candidate_id")
            
            # Cosine similarity helper: Chroma returns L2 distance by default.
            # We can represent similarity. Higher distance = less similar.
            # L2 distance is typically between 0 and 2. We convert to a generic similarity percentage.
            distance = distances[idx]
            similarity_score = max(0.0, min(1.0, 1.0 - (distance / 2.0)))
            
            chunk_data = {
                "chunk_text": documents[idx],
                "score": round(similarity_score * 100, 1)
            }
            
            if cand_id not in grouped_results:
                # Deserialize structured JSON if present
                structured_data = {}
                struct_json = metadata.get("structured_resume_json")
                if struct_json:
                    try:
                        structured_data = json.loads(struct_json)
                    except Exception:
                        pass
                
                grouped_results[cand_id] = {
                    "candidate_id": cand_id,
                    "candidate_name": metadata.get("candidate_name", "Unknown"),
                    "candidate_email": metadata.get("candidate_email", "Unknown"),
                    "file_name": metadata.get("file_name", "Unknown"),
                    "structured_resume": structured_data,
                    "best_score": chunk_data["score"],
                    "matching_chunks": [chunk_data]
                }
            else:
                # Update best score and add matching chunk details
                grouped_results[cand_id]["matching_chunks"].append(chunk_data)
                if chunk_data["score"] > grouped_results[cand_id]["best_score"]:
                    grouped_results[cand_id]["best_score"] = chunk_data["score"]
                    
        # Return list of candidates sorted by highest matching score
        sorted_candidates = list(grouped_results.values())
        sorted_candidates.sort(key=lambda x: x["best_score"], reverse=True)
        return sorted_candidates

    def list_all_candidates(self) -> list[dict]:
        """Retrieves metadata for all unique candidates indexed in the store."""
        all_data = self.collection.get(include=["metadatas"])
        if not all_data or not all_data["metadatas"]:
            return []
            
        unique_candidates = {}
        for metadata in all_data["metadatas"]:
            cand_id = metadata.get("candidate_id")
            if cand_id and cand_id not in unique_candidates:
                structured_data = {}
                struct_json = metadata.get("structured_resume_json")
                if struct_json:
                    try:
                        structured_data = json.loads(struct_json)
                    except Exception:
                        pass
                unique_candidates[cand_id] = {
                    "candidate_id": cand_id,
                    "candidate_name": metadata.get("candidate_name", "Unknown"),
                    "candidate_email": metadata.get("candidate_email", "Unknown"),
                    "file_name": metadata.get("file_name", "Unknown"),
                    "structured_resume": structured_data
                }
        return list(unique_candidates.values())
