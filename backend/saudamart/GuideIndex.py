import re
import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock

from sqlite_vec import load, serialize_float32


BACKEND = Path(__file__).resolve().parents[1]
GUIDE = BACKEND / "knowledge" / "savings-committee-guide.md"
DEFAULT_INDEX = BACKEND / ".ledger-data" / "guide.sqlite"
DEFAULT_CACHE = BACKEND / ".ledger-data" / "models"
MODEL = "BAAI/bge-small-en-v1.5"


class GuideUnavailable(ValueError):
    pass


@contextmanager
def database(path: Path, *, readonly: bool):
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro" if readonly else path, uri=readonly)) as db:
        db.enable_load_extension(True)
        try:
            load(db)
        finally:
            db.enable_load_extension(False)
        yield db


class GuideIndex:
    """Read-only semantic search of the public, versioned operating guide."""

    def __init__(self, path: Path, cache: Path):
        self.path = path.resolve()
        self.cache = cache.resolve()
        self._embedding = None
        self._lock = Lock()

    def embedding(self):
        with self._lock:
            if self._embedding is None:
                from fastembed import TextEmbedding

                self._embedding = TextEmbedding(MODEL, cache_dir=str(self.cache), threads=2)
            return self._embedding

    def build(self):
        sections = []
        for section in GUIDE.read_text(encoding="utf-8").split("\n## ")[1:]:
            title, _, excerpt = section.partition("\n")
            anchor = re.sub(r"[^a-z0-9]+", "-", title.casefold()).strip("-")
            sections.append((anchor, title, excerpt.strip()))
        vectors = self.embedding().passage_embed([f"{title}\n{excerpt}" for _, title, excerpt in sections])
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=self.path.parent) as staging:
            temporary = Path(staging) / self.path.name
            with database(temporary, readonly=False) as db, db:
                db.execute("create table metadata (model text not null)")
                db.execute("insert into metadata values (?)", (MODEL,))
                db.execute(
                    "create table sections (id text primary key, title text not null, "
                    "excerpt text not null, embedding blob not null)"
                )
                db.executemany(
                    "insert into sections values (?, ?, ?, ?)",
                    ((*section, serialize_float32(vector)) for section, vector in zip(sections, vectors, strict=True)),
                )
            temporary.replace(self.path)
        return len(sections)

    def check(self):
        if not self.path.is_file():
            raise GuideUnavailable("Build the ledger guide index before starting the assistant.")

    def search(self, query: str) -> list[dict]:
        self.check()
        try:
            with database(self.path, readonly=True) as db:
                if db.execute("select model from metadata").fetchone() != (MODEL,):
                    raise GuideUnavailable("Rebuild the ledger guide index for the current model.")
                vector = serialize_float32(next(self.embedding().query_embed(query)))
                rows = db.execute(
                    "select id, title, excerpt, vec_distance_cosine(embedding, ?) as distance "
                    "from sections where distance <= 0.65 order by distance, id limit 2",
                    (vector,),
                ).fetchall()
        except sqlite3.Error as error:
            raise GuideUnavailable("The ledger guide index could not be read.") from error
        return [{"id": anchor, "title": title, "excerpt": excerpt} for anchor, title, excerpt, _ in rows]
