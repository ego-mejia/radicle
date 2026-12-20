# PyInstaller spec for the Mac app's server (ADR 0048). Run from desktop/ by build-mac.sh.
from pathlib import Path

from PyInstaller.utils.hooks import collect_all, collect_data_files, collect_submodules

ROOT = Path(SPECPATH).parent.parent  # noqa: F821  (PyInstaller defines SPECPATH)
BACKEND = ROOT / "backend"

datas = [
    (str(BACKEND / "alembic.ini"), "."),
    (str(BACKEND / "migrations"), "migrations"),
    (str(ROOT / "frontend" / "dist"), "static"),
    *collect_data_files("gumball_factory"),
    *collect_data_files("docx"),
]
binaries = []
# Migrations, routers and jobs are found at run time, so take every module.
hiddenimports = [
    *collect_submodules("gumball_factory"),
    *collect_submodules("uvicorn"),
    *collect_submodules("alembic"),
    "sqlalchemy.dialects.postgresql.asyncpg",
    "sqlalchemy.dialects.postgresql.psycopg",
    # mcp.cli needs typer, which the server does not install.
    *collect_submodules("mcp", filter=lambda name: not name.startswith("mcp.cli")),
]
for package in ("procrastinate", "lark", "pycrdt", "asyncpg", "psycopg", "psycopg_binary"):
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
pyz = PYZ(a.pure)  # noqa: F821
exe = EXE(  # noqa: F821
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="gumball-factory-server",
    console=True,
    codesign_identity=None,
)
coll = COLLECT(exe, a.binaries, a.datas, name="server")  # noqa: F821
