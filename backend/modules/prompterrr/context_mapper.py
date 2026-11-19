"""Context Mapper & AST extractor per Prompterrr (JLauncherOS) con limiti rigidi di memoria."""

import ast
import logging
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Set

logger = logging.getLogger("jlauncheros.prompterrr.context_mapper")


@dataclass
class ProjectContext:
    """Snapshot strutturale di un repository target."""

    root_path: Path
    directory_tree: str
    type_definitions: Dict[str, str] = field(default_factory=dict)
    markdown_rules: Dict[str, str] = field(default_factory=dict)
    ast_symbols: Dict[str, List[str]] = field(default_factory=dict)
    scanned_files_count: int = 0
    total_context_size_chars: int = 0


class ContextMapper:
    """Estrae albero directory, simboli AST (Python/TS) e linee guida con guardie anti-bloat."""

    DEFAULT_IGNORED_DIRS: Set[str] = {
        ".git",
        "node_modules",
        "__pycache__",
        ".venv",
        "venv",
        "target",
        "dist",
        "build",
        ".next",
        ".turbo",
        ".idea",
        ".vscode",
        ".system_generated",
        "coverage",
    }

    def __init__(
        self,
        target_dir: Path,
        ignored_dirs: Optional[Set[str]] = None,
        max_file_size_kb: int = 128,
    ) -> None:
        self.target_dir = Path(target_dir).resolve()
        self.ignored_dirs = set(ignored_dirs) if ignored_dirs is not None else self.DEFAULT_IGNORED_DIRS
        self.max_file_size_bytes = max_file_size_kb * 1024

    def _is_ignored(self, path: Path) -> bool:
        return any(part in self.ignored_dirs for part in path.parts)

    def _safe_read_text(self, file_path: Path) -> Optional[str]:
        try:
            stat_result = file_path.stat()
            if stat_result.st_size > self.max_file_size_bytes:
                return None
            raw_bytes = file_path.read_bytes()
            if b"\x00" in raw_bytes[:1024]:
                return None
            return raw_bytes.decode("utf-8", errors="replace")
        except Exception as exc:
            logger.error("Errore lettura sicura '%s': %s", file_path, exc, exc_info=True)
            return None

    def build_directory_tree(self, max_depth: int = 3, max_entries: int = 120) -> str:
        if not self.target_dir.exists():
            return f"{self.target_dir.name}/ [Directory non trovata]"

        lines: List[str] = [f"{self.target_dir.name}/"]
        emitted = 0

        def _walk(current_dir: Path, prefix: str, depth: int) -> None:
            nonlocal emitted
            if depth > max_depth or emitted >= max_entries:
                return
            try:
                entries = sorted(
                    [
                        e
                        for e in current_dir.iterdir()
                        if e.name not in self.ignored_dirs and not e.name.startswith(".DS_Store")
                    ],
                    key=lambda e: (not e.is_dir(), e.name.lower()),
                )
            except Exception as exc:
                logger.error("Errore listing directory '%s': %s", current_dir, exc, exc_info=True)
                return

            count = len(entries)
            for idx, entry in enumerate(entries):
                if emitted >= max_entries:
                    lines.append(f"{prefix}└── ... (troncato a {max_entries} voci)")
                    return
                is_last = idx == (count - 1)
                connector = "└── " if is_last else "├── "
                sub_prefix = "    " if is_last else "│   "
                emitted += 1
                if entry.is_dir():
                    lines.append(f"{prefix}{connector}{entry.name}/")
                    _walk(entry, prefix + sub_prefix, depth + 1)
                else:
                    lines.append(f"{prefix}{connector}{entry.name}")

        _walk(self.target_dir, "", depth=1)
        return "\n".join(lines)

    @staticmethod
    def extract_python_ast_symbols(source: str) -> List[str]:
        """Estrae classi e funzioni top-level via `ast` standard library senza eseguire il modulo."""
        symbols: List[str] = []
        try:
            tree = ast.parse(source)
            for node in tree.body:
                if isinstance(node, ast.ClassDef):
                    methods = [
                        f".{m.name}()"
                        for m in node.body
                        if isinstance(m, (ast.FunctionDef, ast.AsyncFunctionDef)) and not m.name.startswith("_")
                    ]
                    suffix = f" [{', '.join(methods[:5])}]" if methods else ""
                    symbols.append(f"class {node.name}{suffix}")
                elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    prefix = "async def" if isinstance(node, ast.AsyncFunctionDef) else "def"
                    symbols.append(f"{prefix} {node.name}()")
        except SyntaxError:
            pass
        return symbols[:20]

    @staticmethod
    def extract_ts_symbols(source: str) -> List[str]:
        """Estrae export principali TypeScript (interface, type, class, function, const)."""
        matches = re.findall(
            r"^\s*export\s+(?:default\s+)?(?:async\s+)?(interface|type|class|function|const)\s+([A-Za-z_][A-Za-z0-9_]*)",
            source,
            flags=re.MULTILINE,
        )
        return [f"{kind} {name}" for kind, name in matches[:20]]

    def ingest_context(
        self,
        max_tree_depth: int = 3,
        focus_files: Optional[List[str]] = None,
    ) -> ProjectContext:
        tree = self.build_directory_tree(max_depth=max_tree_depth)
        types_map: Dict[str, str] = {}
        rules_map: Dict[str, str] = {}
        ast_symbols: Dict[str, List[str]] = {}

        if not self.target_dir.exists():
            return ProjectContext(root_path=self.target_dir, directory_tree=tree)

        # 1. Estrai regole markdown principali e tipi
        for name in ("GEMINI.md", "README.md", "docs/03_MASTER_ROADMAP.md"):
            candidate = self.target_dir / name
            if candidate.is_file():
                content = self._safe_read_text(candidate)
                if content:
                    rules_map[name] = content[:1800]

        for fp_rel in focus_files or []:
            candidate = Path(fp_rel)
            if not candidate.is_absolute():
                candidate = self.target_dir / fp_rel
            if candidate.is_file():
                content = self._safe_read_text(candidate)
                if content:
                    rel_key = (
                        str(candidate.relative_to(self.target_dir))
                        if candidate.is_relative_to(self.target_dir)
                        else str(candidate)
                    )
                    if candidate.suffix == ".py":
                        syms = self.extract_python_ast_symbols(content)
                        if syms:
                            ast_symbols[rel_key] = syms
                    elif candidate.suffix in (".ts", ".tsx"):
                        syms = self.extract_ts_symbols(content)
                        if syms:
                            ast_symbols[rel_key] = syms
                    types_map[rel_key] = content[:2000]

        # 2. Scan rapido di interfacce TS/Python (limitato a max 12 file)
        checked = 0
        for path in self.target_dir.rglob("*"):
            if checked >= 12:
                break
            if not path.is_file() or self._is_ignored(path):
                continue
            rel = str(path.relative_to(self.target_dir))
            lname = path.name.lower()
            if lname.endswith(".d.ts") or lname in {"types.ts", "ipc_schema.ts", "schemas.py"}:
                content = self._safe_read_text(path)
                if content:
                    types_map.setdefault(rel, content[:1600])
                    syms = (
                        self.extract_python_ast_symbols(content)
                        if path.suffix == ".py"
                        else self.extract_ts_symbols(content)
                    )
                    if syms:
                        ast_symbols.setdefault(rel, syms)
                    checked += 1

        total_files = len(types_map) + len(rules_map)
        total_chars = (
            len(tree)
            + sum(len(c) for c in types_map.values())
            + sum(len(c) for c in rules_map.values())
        )
        return ProjectContext(
            root_path=self.target_dir,
            directory_tree=tree,
            type_definitions=types_map,
            markdown_rules=rules_map,
            ast_symbols=ast_symbols,
            scanned_files_count=total_files,
            total_context_size_chars=total_chars,
        )
