#!/usr/bin/env python3
r"""Where FilmCraft lives on *this* machine.

The same tools run on the Windows studio PC (E:\FilmCraft\Projects, Drive on G:)
and on a Mac (~/FilmCraft/Projects, Drive under ~/Library/CloudStorage), so
nothing may be hardcoded to one of them. sync.env always wins; everything here
is only the fallback for when it says nothing.

  from fcenv import host, find_projects, find_drive
"""
import os
import socket
import sys
from pathlib import Path

MAC = sys.platform == "darwin"
WIN = sys.platform.startswith("win")

# The library folder Drive for desktop mirrors, whatever the account is called.
LIBRARY = "FilmCraft-Library"


def host():
    """A stable name for this machine, so two workers do not look like one."""
    return (os.environ.get("COMPUTERNAME") or socket.gethostname().split(".")[0] or "unknown")


def find_projects(preferred=None):
    r"""The Projects folder.

    The tools live inside it (<Projects>\_tools\), so on either machine the
    script's own location is the reliable answer; `preferred` (sync.env's
    FILMCRAFT_PROJECTS) only overrides it when it actually exists.
    """
    if preferred:
        try:
            if Path(preferred).is_dir():
                return Path(preferred)
        except OSError:
            pass
    return Path(__file__).resolve().parent.parent


def drive_candidates():
    """Every place Drive for desktop puts a mirrored folder, this OS first."""
    home = Path.home()
    out = []
    if not WIN:
        # Modern Drive for desktop: ~/Library/CloudStorage/GoogleDrive-<account>/My Drive
        cs = home / "Library" / "CloudStorage"
        try:
            for d in sorted(cs.glob("GoogleDrive-*")):
                out.append(d / "My Drive" / LIBRARY)
                out.append(d / "Shared drives" / LIBRARY)
        except OSError:
            pass
        out += [home / "Google Drive" / "My Drive" / LIBRARY,
                home / "Google Drive" / LIBRARY]
    else:
        out += [Path(r"G:\My Drive") / LIBRARY, Path(r"H:\My Drive") / LIBRARY,
                Path(r"G:\Shared drives") / LIBRARY]
    out += [home / "My Drive" / LIBRARY, home / LIBRARY]
    return out


def find_drive(preferred=None):
    """The mirrored library folder, or None when Drive is not running here."""
    for c in ([preferred] if preferred else []) + drive_candidates():
        try:
            p = Path(c)
            if p.is_dir():
                return p
        except OSError:
            continue  # a drive letter that exists but has no file system
    return None
