# PyInstaller spec for the Mac app's server (ADR 0048). Run from desktop/ by build-mac.sh.
from pathlib import Path

from PyInstaller.config import CONF
from PyInstaller.utils.hooks import collect_all, collect_data_files, collect_submodules

ROOT = Path(SPECPATH).parent.parent  # noqa: F821  (PyInstaller defines SPECPATH)
BACKEND = ROOT / "backend"

datas = [
    (str(BACKEND / "alembic.ini"), "."),
    (str(BACKEND / "migrations"), "migrations"),
    (str(ROOT / "frontend" / "dist"), "static"),
    *collect_data_files("radicle"),
    *collect_data_files("docx"),
]
binaries = []
# Migrations, routers and jobs are found at run time, so take every module.
hiddenimports = [
    *collect_submodules("radicle"),
    *collect_submodules("uvicorn"),
    *collect_submodules("alembic"),
    "sqlalchemy.dialects.postgresql.asyncpg",
    "sqlalchemy.dialects.postgresql.psycopg",
    # mcp.cli needs typer, which the server does not install.
    *collect_submodules("mcp", filter=lambda name: not name.startswith("mcp.cli")),
]
# onnxruntime and tokenizers run the local embedding models of Docs search (RAD-203).
PACKAGES = ("procrastinate", "lark", "pycrdt", "asyncpg", "psycopg", "psycopg_binary")
for package in (*PACKAGES, "onnxruntime", "tokenizers"):
    pkg_datas, pkg_binaries, pkg_hidden = collect_all(package)
    datas += pkg_datas
    binaries += pkg_binaries
    hiddenimports += pkg_hidden

a = Analysis(  # noqa: F821
    [str(Path(SPECPATH) / "main.py")],  # noqa: F821
    pathex=[str(BACKEND)],
    datas=datas,
    binaries=binaries,
    hiddenimports=hiddenimports,
    excludes=["tkinter", "pytest", "mypy"],
    noarchive=False,
)
# Playwright's driver is 130 MB of Node; PDF exports stay a Docker feature for now.
a.datas = [d for d in a.datas if not d[0].startswith("playwright/driver")]
a.binaries = [b for b in a.binaries if not b[0].startswith("playwright/driver")]
# Bytecode caches from the checkout (e.g. migrations/versions/__pycache__) hold its absolute
# path; alembic reads the .py files.
a.datas = [d for d in a.datas if "__pycache__" not in d[0] and not d[0].endswith(".pyc")]
# The published app must not carry this machine's home folder. uv's Python writes its own
# install path into _sysconfigdata; collect a copy with that path replaced, and drop its cached
# code object so PYZ compiles the copy.
HOME = str(Path.home())
CLEAN = Path(SPECPATH).parent / "build" / "clean-modules"  # noqa: F821
code_cache = CONF["code_cache"].get(id(a.pure)) or {}
for i, (name, src, kind) in enumerate(a.pure):
    if not (src and src.endswith(".py")):
        continue
    text = Path(src).read_text(errors="ignore")
    if HOME not in text:
        continue
    if not name.startswith("_sysconfigdata"):
        raise SystemExit(f"{name} ({src}) holds {HOME}; the published app must not")
    CLEAN.mkdir(parents=True, exist_ok=True)
    clean = CLEAN / f"{name}.py"
    clean.write_text(text.replace(HOME, "/home/user"))
    a.pure[i] = (name, str(clean), kind)
    code_cache.pop(name, None)
pyz = PYZ(a.pure)  # noqa: F821
exe = EXE(  # noqa: F821
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="radicle-server",
    console=True,
    codesign_identity=None,
)
coll = COLLECT(exe, a.binaries, a.datas, name="server")  # noqa: F821
