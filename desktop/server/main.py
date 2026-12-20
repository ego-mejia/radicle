"""Entry point of the Mac app's server, frozen by PyInstaller (ADR 0048)."""

import multiprocessing
import sys

from gumball_factory.desktop.launcher import run

if __name__ == "__main__":
    multiprocessing.freeze_support()
    run(sys.argv[1:])
