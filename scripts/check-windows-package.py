#!/usr/bin/env python3
"""Check the Windows release archive, installer, and target architecture."""
import struct
import sys
from pathlib import Path
from zipfile import ZipFile


def pe_machine(stream):
    header = stream.read(64)
    if len(header) != 64 or header[:2] != b"MZ":
        raise ValueError("Missing DOS executable header")
    offset = struct.unpack_from("<I", header, 60)[0]
    if not 64 <= offset <= 1024 * 1024:
        raise ValueError(f"Invalid PE header offset: {offset}")
    stream.seek(offset)
    pe = stream.read(6)
    if len(pe) != 6 or pe[:4] != b"PE\0\0":
        raise ValueError("Missing PE executable header")
    return struct.unpack_from("<H", pe, 4)[0]


def main(directory, version, arch):
    expected = {"x86_64": (0x8664, "x64compatible"), "aarch64": (0xAA64, "arm64")}
    machine, inno_arch = expected[arch]
    directory = Path(directory)
    installer = directory / "Cozydict-setup.exe"
    with installer.open("rb") as stream:
        if installer.stat().st_size == 0 or stream.read(2) != b"MZ":
            raise ValueError("Missing or invalid Windows installer")
    script = (directory / "Cozydict.iss").read_text(encoding="utf-8-sig")
    for directive in ("ArchitecturesAllowed", "ArchitecturesInstallIn64BitMode"):
        if f"{directive}={inno_arch}" not in script.splitlines():
            raise ValueError(f"Installer is missing {directive}={inno_arch}")
    archive = directory / f"Cozydict-{version}-windows-{arch}.zip"
    with ZipFile(archive) as package:
        for name in ("Cozydict/Cozydict.exe", "Cozydict/nsh/assets/assets/cozydict-cli.bin"):
            with package.open(name) as stream:
                actual = pe_machine(stream)
            if actual != machine:
                raise ValueError(f"{name}: PE machine 0x{actual:04x}, expected 0x{machine:04x}")
            print(f"Verified {name}: {arch}")
    print(f"Verified Windows {arch} installer and archive")


if __name__ == "__main__":
    main(*sys.argv[1:])
