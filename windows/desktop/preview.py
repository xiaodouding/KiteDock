import base64, io, json, os, re, sys, tempfile
from pathlib import Path
from PIL import Image, ImageOps

r = json.load(sys.stdin.buffer)
kind, value = r['kind'], r['value']
if kind == 'inline':
    src = io.BytesIO(base64.b64decode(value.split(',', 1)[1], validate=True))
else:
    if not re.fullmatch(r'[a-zA-Z]:/[^:\x00-\x1f]+', value) or '..' in value.split('/'):
        sys.exit(1)
    # Reject network drives and reparse escapes before opening local paths.
    import ctypes
    if ctypes.windll.kernel32.GetDriveTypeW(value[:3]) != 3:
        sys.exit(1)
    raw = Path(value)
    if any(p.is_symlink() or p.is_junction() for p in [*reversed(raw.parents), raw]):
        sys.exit(1)
    src = raw.resolve(strict=True)
    workspace = src.is_relative_to((Path(os.environ['LOCALAPPDATA']) / 'KiteDock' / '手机工作区').resolve()) and not any(p.startswith('.') for p in src.parts)
    screenshot = src.parent == Path(tempfile.gettempdir()).resolve() and re.fullmatch(r'codex-clipboard-[a-f0-9-]+\.png', src.name, re.I)
    if not (kind == 'attachment' or workspace or (kind == 'header' and screenshot)):
        sys.exit(1)
    if not src.is_file() or src.stat().st_size > 48*1024*1024:
        sys.exit(1)
edge = 2560 if r['large'] else 640
with Image.open(src, formats=['PNG','JPEG','GIF','WEBP','BMP','AVIF']) as im:
    if im.width*im.height > 50000000:
        sys.exit(1)
    im.thumbnail((edge,edge),Image.Resampling.LANCZOS)
    im = ImageOps.exif_transpose(im).convert('RGBA')
    out = Image.new('RGB',im.size,'white')
    out.paste(im,mask=im.getchannel('A'))
    out.save(sys.stdout.buffer,'JPEG',quality=92 if r['large'] else 82)
