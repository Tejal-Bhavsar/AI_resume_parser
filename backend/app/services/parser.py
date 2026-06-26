import io
from pypdf import PdfReader
from docx import Document

class DocumentParser:
    @staticmethod
    def parse_pdf(file_bytes: bytes) -> str:
        text = []
        try:
            pdf_file = io.BytesIO(file_bytes)
            reader = PdfReader(pdf_file)
            for page in reader.pages:
                page_text = page.extract_text()
                if page_text:
                    text.append(page_text)
            return "\n".join(text)
        except Exception as e:
            raise ValueError(f"Failed to parse PDF: {str(e)}")

    @staticmethod
    def parse_docx(file_bytes: bytes) -> str:
        try:
            docx_file = io.BytesIO(file_bytes)
            doc = Document(docx_file)
            text = []
            
            # Extract text from paragraphs
            for paragraph in doc.paragraphs:
                if paragraph.text.strip():
                    text.append(paragraph.text)
            
            # Extract text from tables (often used in resumes for skills/formatting)
            for table in doc.tables:
                for row in table.rows:
                    row_text = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                    # Deduplicate row text (merged cells can cause duplicates)
                    unique_row_text = []
                    for t in row_text:
                        if not unique_row_text or unique_row_text[-1] != t:
                            unique_row_text.append(t)
                    if unique_row_text:
                        text.append(" | ".join(unique_row_text))
                        
            return "\n".join(text)
        except Exception as e:
            raise ValueError(f"Failed to parse Word Document: {str(e)}")

    @classmethod
    def parse_file(cls, file_name: str, file_bytes: bytes) -> str:
        ext = file_name.split(".")[-1].lower()
        if ext == "pdf":
            return cls.parse_pdf(file_bytes)
        elif ext in ["docx", "doc"]:
            return cls.parse_docx(file_bytes)
        else:
            raise ValueError(f"Unsupported file type: .{ext}. Only PDF and DOCX files are supported.")
