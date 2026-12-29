import io, os, re, zipfile
from functools import lru_cache
from hashlib import sha256
from tempfile import TemporaryDirectory
from pathlib import Path
from threading import Lock
import pymupdf
import requests
from docx import Document
from docx.shared import Pt, RGBColor
from docx.table import Table
from docx.text.paragraph import Paragraph

PDF_LOCK = Lock()

# The legacy native Render build installs Python dependencies only. Fetch
# the same pinned English language file as the Docker image on the first scan.
OCR_URL = "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/87416418657359cb625c412a48b6e1d6d41c29bd/eng.traineddata"
OCR_DIGEST = "7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2"


@lru_cache(maxsize=1)
def native_ocr():
    try:
        with requests.get(
            OCR_URL, timeout=(4, 15), allow_redirects=False, stream=True
        ) as response:
            if response.status_code != 200:
                return None
            payload = response.raw.read(5 * 1024 * 1024, decode_content=True)
        if sha256(payload).hexdigest() != OCR_DIGEST:
            return None
        folder = TemporaryDirectory(prefix="nexhem-ocr-")
        (Path(folder.name) / "eng.traineddata").write_bytes(payload)
        return folder
    except (OSError, requests.RequestException):
        return None


def ocr_data():
    if os.getenv("TESSDATA_PREFIX"):
        return os.environ["TESSDATA_PREFIX"]
    if os.getenv("RENDER") == "true":
        folder = native_ocr()
        if folder:
            return folder.name
        native_ocr.cache_clear()
    return None


def validate(file, buffer=None):
    ext = Path(file.filename or "").suffix.lower()
    mime = {
        ".pdf": "application/pdf",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".txt": "text/plain",
    }
    if ext not in mime or file.mimetype not in (
        mime[ext],
        "application/octet-stream",
        "",
    ):
        raise ValueError(
            "Choose a PDF, DOCX or UTF-8 text file with the matching file type."
        )
    raw = buffer if buffer is not None else file.read(5 * 1024 * 1024 + 1)
    if not raw or len(raw) > 5 * 1024 * 1024:
        raise ValueError("Choose a nonempty file up to 5 MB.")
    if raw.startswith(b"%PDF") != (ext == ".pdf") or raw.startswith(b"PK\x03\x04") != (
        ext == ".docx"
    ):
        raise ValueError("The file contents do not match its extension.")
    return ext, raw


def extract(ext, raw, previews=None):
    try:
        if ext == ".txt":
            return raw.decode("utf-8-sig")
        if ext == ".docx":
            with zipfile.ZipFile(io.BytesIO(raw)) as z:
                if (
                    len(z.infolist()) > 400
                    or sum(i.file_size for i in z.infolist()) > 18000000
                    or "word/document.xml" not in z.namelist()
                ):
                    raise ValueError("Invalid or oversized DOCX archive.")
            d = Document(io.BytesIO(raw))
            parts = []
            for p in d.iter_inner_content():
                if isinstance(p, Paragraph):
                    parts.append(p.text)
                if isinstance(p, Table):
                    parts.extend(
                        " | ".join(c.text for c in row.cells) for row in p.rows
                    )
            return "\n".join(parts)
        with PDF_LOCK, pymupdf.open(stream=raw, filetype="pdf") as pdf:
            if pdf.needs_pass:
                raise ValueError("This PDF is encrypted. Upload an unlocked copy.")
            if len(pdf) > 30:
                raise ValueError("PDFs can contain up to 30 pages.")
            parts = []
            for page in pdf:
                longest = max(page.rect.width, page.rect.height)
                if longest > 4000 or longest < 1:
                    raise ValueError("Invalid or oversized PDF page.")
                value = page.get_text(sort=True)
                if not value.strip() and (tessdata := ocr_data()):
                    value = page.get_text(
                        textpage=page.get_textpage_ocr(
                            full=True, dpi=144, tessdata=tessdata
                        )
                    )
                parts.append(value)
                if previews is not None:
                    scale = min(2, 1400 / longest)
                    img = page.get_pixmap(
                        matrix=pymupdf.Matrix(scale, scale), alpha=False
                    )
                    previews.append(img.tobytes("jpeg", jpg_quality=82))
            if not "".join(parts).strip():
                raise ValueError(
                    "Scanned PDF has no readable text. Enable OCR or paste the text."
                )
            return "\n".join(parts)
    except UnicodeError:
        raise ValueError("Save plain text as UTF-8.")
    except ValueError as e:
        if str(e).startswith(
            ("This PDF", "PDFs can", "Invalid or oversized", "Scanned PDF")
        ):
            raise
        raise ValueError("Cannot read the document. Re-export it and try again.")
    except Exception:
        raise ValueError(
            "Damaged or unsupported document. Check OCR availability or paste text."
        )


def clean(text):
    if not isinstance(text, str) or re.search(r"[\x00-\x08\x0b\x0e-\x1f]", text):
        raise ValueError("Use readable text.")
    text = text.replace("\r", "").replace("\f", "\n").strip()
    if len(text) < 20 or len(text) > 50000 or text.count("\n") > 1200:
        raise ValueError("Provide 20–50,000 characters and up to 1,200 lines.")
    return text


def docx(body, headings, modern):
    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Calibri" if modern else "Georgia"
    style.font.size = Pt(11)
    for i, line in enumerate(body.splitlines()):
        if not line.strip():
            continue
        if not i or line.strip().rstrip(":").lower() in headings:
            r = doc.add_paragraph().add_run(line)
            r.bold = True
            r.font.size = Pt(18 if not i else 13)
            r.font.color.rgb = RGBColor.from_string("4742A8" if modern else "202124")
        else:
            doc.add_paragraph(line)
    out = io.BytesIO()
    doc.save(out)
    out.seek(0)
    return out
