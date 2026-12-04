"""Motore di memoria persistente SQLite WAL + FTS5 BM25 per JARVIS / JLauncherOS su M4."""

import logging
import os
import re
import sqlite3
import tempfile
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from core.thread_pool import run_in_thread_pool

logger = logging.getLogger("jlauncheros.memory_engine")

APP_MEMORY_DB_PATH = (
    Path.home() / "Library" / "Application Support" / "com.jarvis.jlauncheros" / "jarvis_memory.db"
)


def _sanitize_fts_query(raw_query: str) -> str:
    """Converte una query utente in espressione FTS5 sicura senza errori di sintassi."""
    tokens = re.findall(r"[\w]+", raw_query, flags=re.UNICODE)
    if not tokens:
        return ""
    # Ogni token viene quotato e cercato con prefix match, unito con AND se breve o OR altrimenti
    if len(tokens) <= 3:
        return " AND ".join(f'"{t}"*' for t in tokens)
    return " OR ".join(f'"{t}"*' for t in tokens)


class MemoryEngine:
    """Engine locale SQLite WAL + FTS5 BM25 con offloading su ThreadPoolExecutor M4."""

    def __init__(self, db_path: Optional[Path] = None) -> None:
        self._explicit_path = db_path
        self._temp_dir: Optional[tempfile.TemporaryDirectory[str]] = None
        self._conn: Optional[sqlite3.Connection] = None
        self._lock = threading.RLock()
        self._initialized: bool = False

    @property
    def db_path(self) -> Path:
        if self._explicit_path is not None:
            return Path(self._explicit_path)
        if "PYTEST_CURRENT_TEST" in os.environ:
            if self._temp_dir is None:
                self._temp_dir = tempfile.TemporaryDirectory(prefix="jlauncher_mem_test_")
            return Path(self._temp_dir.name) / "jarvis_memory_test.db"
        return APP_MEMORY_DB_PATH

    def _get_connection_sync(self) -> sqlite3.Connection:
        if self._conn is not None:
            return self._conn
        target = self.db_path
        target.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(str(target), check_same_thread=False, timeout=5.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute("PRAGMA synchronous = NORMAL;")
        conn.execute("PRAGMA temp_store = MEMORY;")
        conn.execute("PRAGMA mmap_size = 268435456;")
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA busy_timeout = 5000;")
        self._conn = conn
        return conn

    def initialize_sync(self) -> None:
        with self._lock:
            conn = self._get_connection_sync()
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS memories (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    category TEXT NOT NULL DEFAULT 'general',
                    title TEXT NOT NULL DEFAULT '',
                    content TEXT NOT NULL,
                    tags TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_memories_category_updated
                    ON memories(category, updated_at DESC);

                CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
                    title,
                    content,
                    category,
                    tags,
                    content='memories',
                    content_rowid='id',
                    tokenize='unicode61 remove_diacritics 2'
                );

                CREATE TRIGGER IF NOT EXISTS memories_ai AFTER INSERT ON memories BEGIN
                    INSERT INTO memories_fts(rowid, title, content, category, tags)
                    VALUES (new.id, new.title, new.content, new.category, new.tags);
                END;

                CREATE TRIGGER IF NOT EXISTS memories_ad AFTER DELETE ON memories BEGIN
                    INSERT INTO memories_fts(memories_fts, rowid, title, content, category, tags)
                    VALUES ('delete', old.id, old.title, old.content, old.category, old.tags);
                END;

                CREATE TRIGGER IF NOT EXISTS memories_au AFTER UPDATE ON memories BEGIN
                    INSERT INTO memories_fts(memories_fts, rowid, title, content, category, tags)
                    VALUES ('delete', old.id, old.title, old.content, old.category, old.tags);
                    INSERT INTO memories_fts(rowid, title, content, category, tags)
                    VALUES (new.id, new.title, new.content, new.category, new.tags);
                END;
                """
            )
            conn.commit()
            self._initialized = True

    async def initialize(self) -> None:
        await run_in_thread_pool(self.initialize_sync)

    def _remember_sync(
        self,
        content: str,
        category: str = "general",
        title: str = "",
        tags: str = "",
    ) -> Dict[str, Any]:
        clean_content = content.strip()
        if not clean_content:
            raise ValueError("Il contenuto da memorizzare non può essere vuoto.")
        now_iso = datetime.now(timezone.utc).isoformat()
        with self._lock:
            if not self._initialized or self._conn is None:
                self.initialize_sync()
            assert self._conn is not None
            cur = self._conn.execute(
                """
                INSERT INTO memories (category, title, content, tags, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (category.strip() or "general", title.strip(), clean_content, tags.strip(), now_iso, now_iso),
            )
            self._conn.commit()
            row_id = int(cur.lastrowid or 0)
            return {
                "id": row_id,
                "category": category.strip() or "general",
                "title": title.strip(),
                "content": clean_content,
                "tags": tags.strip(),
                "created_at": now_iso,
                "updated_at": now_iso,
            }

    async def remember(
        self,
        content: str,
        category: str = "general",
        title: str = "",
        tags: str = "",
    ) -> Dict[str, Any]:
        return await run_in_thread_pool(self._remember_sync, content, category, title, tags)

    def _recall_sync(
        self,
        query: str = "",
        limit: int = 8,
        category: Optional[str] = None,
    ) -> Dict[str, Any]:
        safe_limit = max(1, min(50, int(limit)))
        with self._lock:
            if not self._initialized or self._conn is None:
                self.initialize_sync()
            assert self._conn is not None

            fts_expr = _sanitize_fts_query(query or "")
            items: List[Dict[str, Any]] = []

            if fts_expr:
                sql = """
                    SELECT
                        m.id,
                        m.category,
                        m.title,
                        m.content,
                        m.tags,
                        m.created_at,
                        m.updated_at,
                        bm25(memories_fts) AS rank
                    FROM memories_fts
                    JOIN memories m ON m.id = memories_fts.rowid
                    WHERE memories_fts MATCH ?
                """
                params: List[Any] = [fts_expr]
                if category:
                    sql += " AND m.category = ?"
                    params.append(category)
                sql += " ORDER BY rank ASC, m.updated_at DESC LIMIT ?"
                params.append(safe_limit)
                rows = self._conn.execute(sql, params).fetchall()
                items = [dict(r) for r in rows]

                # Fallback OR se AND su più parole non produce risultati
                if not items:
                    tokens = re.findall(r"[\w]+", query or "", flags=re.UNICODE)
                    if len(tokens) > 1:
                        or_expr = " OR ".join(f'"{t}"*' for t in tokens)
                        params[0] = or_expr
                        rows = self._conn.execute(sql, params).fetchall()
                        items = [dict(r) for r in rows]
            else:
                if category:
                    rows = self._conn.execute(
                        """
                        SELECT id, category, title, content, tags, created_at, updated_at, 0.0 AS rank
                        FROM memories
                        WHERE category = ?
                        ORDER BY updated_at DESC, id DESC
                        LIMIT ?
                        """,
                        (category, safe_limit),
                    ).fetchall()
                else:
                    rows = self._conn.execute(
                        """
                        SELECT id, category, title, content, tags, created_at, updated_at, 0.0 AS rank
                        FROM memories
                        ORDER BY updated_at DESC, id DESC
                        LIMIT ?
                        """,
                        (safe_limit,),
                    ).fetchall()
                items = [dict(r) for r in rows]

            return {
                "query": query,
                "fts_expression": fts_expr,
                "count": len(items),
                "items": items,
            }

    async def recall(
        self,
        query: str = "",
        limit: int = 8,
        category: Optional[str] = None,
    ) -> Dict[str, Any]:
        return await run_in_thread_pool(self._recall_sync, query, limit, category)

    def _search_university_sync(self, query: str, limit: int = 8, base_dir: Optional[Path] = None) -> Dict[str, Any]:
        """Ricerca veloce su dispense, PDF e appunti in ~/University_ITPS (Sprint 2.1)."""
        uni_root = base_dir or (Path.home() / "University_ITPS")
        q_tokens = [t.lower() for t in re.findall(r"[\w]+", query or "", flags=re.UNICODE)]
        if not q_tokens or not uni_root.exists():
            return {"query": query, "count": 0, "items": []}

        skip_dirs = {".git", "node_modules", "__pycache__", ".venv", "venv", "target"}
        allowed_exts = {".pdf", ".md", ".txt", ".docx", ".c", ".java", ".sql", ".py", ".pptx"}
        matches: List[Dict[str, Any]] = []
        try:
            for root, dirs, files in os.walk(uni_root):
                dirs[:] = [d for d in dirs if d not in skip_dirs and not d.startswith(".")]
                rel_root = os.path.relpath(root, uni_root)
                course_label = rel_root.split(os.sep)[0] if rel_root != "." else "UniHub ITPS"
                for fname in files:
                    if fname.startswith("."):
                        continue
                    ext = os.path.splitext(fname)[1].lower()
                    if ext and ext not in allowed_exts:
                        continue
                    haystack = f"{fname} {rel_root}".lower()
                    if all(tok in haystack for tok in q_tokens):
                        full_path = os.path.join(root, fname)
                        try:
                            size_kb = round(os.path.getsize(full_path) / 1024, 1)
                        except OSError:
                            size_kb = 0.0
                        matches.append(
                            {
                                "name": fname,
                                "path": full_path,
                                "ext": ext.lstrip(".") or "file",
                                "course": course_label,
                                "size_kb": size_kb,
                            }
                        )
                        if len(matches) >= max(1, min(limit, 20)):
                            break
                if len(matches) >= max(1, min(limit, 20)):
                    break
        except Exception as exc:
            logger.error("Errore ricerca locale ~/University_ITPS: %s", exc, exc_info=True)
        return {"query": query, "count": len(matches), "items": matches}

    async def search_university(
        self, query: str, limit: int = 8, base_dir: Optional[Path] = None
    ) -> Dict[str, Any]:
        return await run_in_thread_pool(self._search_university_sync, query, limit, base_dir)

    def close_sync(self) -> None:
        with self._lock:
            if self._conn is not None:
                try:
                    self._conn.close()
                except Exception as exc:
                    logger.error("Errore chiusura SQLite MemoryEngine: %s", exc, exc_info=True)
                finally:
                    self._conn = None
            self._initialized = False
            if self._temp_dir is not None:
                try:
                    self._temp_dir.cleanup()
                except Exception as exc:
                    logger.error("Errore cleanup temp dir MemoryEngine: %s", exc, exc_info=True)
                finally:
                    self._temp_dir = None

    async def close(self) -> None:
        await run_in_thread_pool(self.close_sync)


memory_engine = MemoryEngine()
