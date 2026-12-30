#!/usr/bin/python3
"""The two icon commands NSH's macOS packager needs in the Linux experiment."""
from pathlib import Path
import struct
import sys

from PIL import Image

command = Path(sys.argv[0]).name
args = sys.argv[1:]
if command == "sips":
    if len(args) != 9 or args[:4] != ["-s", "format", "png", "-z"] or args[7] != "--out":
        sys.exit("Unsupported sips invocation")
    height, width = int(args[4]), int(args[5])
    with Image.open(args[6]) as image:
        image.convert("RGBA").resize((width, height), Image.Resampling.LANCZOS).save(args[8], format="PNG")
elif command == "iconutil":
    if len(args) != 5 or args[:2] != ["-c", "icns"] or args[3] != "-o":
        sys.exit("Unsupported iconutil invocation")
    iconset = Path(args[2])
    slots = ((b"icp4", "icon_16x16.png"), (b"icp5", "icon_32x32.png"),
             (b"icp6", "icon_32x32@2x.png"), (b"ic07", "icon_128x128.png"),
             (b"ic08", "icon_256x256.png"), (b"ic09", "icon_512x512.png"),
             (b"ic10", "icon_512x512@2x.png"), (b"ic11", "icon_16x16@2x.png"),
             (b"ic12", "icon_32x32@2x.png"), (b"ic13", "icon_128x128@2x.png"),
             (b"ic14", "icon_256x256@2x.png"))
    chunks = bytearray()
    for kind, filename in slots:
        image = (iconset / filename).read_bytes()
        chunks.extend(kind + struct.pack(">I", len(image) + 8) + image)
    Path(args[4]).write_bytes(b"icns" + struct.pack(">I", len(chunks) + 8) + chunks)
else:
    sys.exit(f"Unsupported icon command: {command}")
