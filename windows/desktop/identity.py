"""Protect this computer's TLS key and one device grant under the Windows user."""
import ctypes as c
from ctypes import wintypes as w
from pathlib import Path
import json, os, sys, tempfile

class Blob(c.Structure):
    _fields_ = [('length', w.DWORD), ('data', c.c_void_p)]

def dpapi(data, protect):
    buf = c.create_string_buffer(data)
    src, dst = Blob(len(data), c.addressof(buf)), Blob()
    api = c.WinDLL('crypt32', use_last_error=True)
    fn = api.CryptProtectData if protect else api.CryptUnprotectData
    if not fn(c.byref(src), None, None, None, None, 1, c.byref(dst)):
        raise c.WinError(c.get_last_error())
    try:
        return c.string_at(dst.data, dst.length)
    finally:
        c.windll.kernel32.LocalFree(c.c_void_p(dst.data))

path = Path(sys.argv[1])
def save(record):
    encrypted = dpapi(json.dumps(record).encode(), True)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(encrypted)
        tmp.flush()
        os.fsync(tmp.fileno())
    os.replace(tmp.name, path)

if sys.argv[2] == 'grant':
    record = json.loads(dpapi(path.read_bytes(), False))
    record['grant'] = json.load(sys.stdin.buffer)
    save(record)
    sys.exit(0)

from datetime import datetime, timezone, timedelta
import ipaddress
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderSVG

ip, port = ipaddress.ip_address(sys.argv[2]), int(sys.argv[3])
now = datetime.now(timezone.utc)
record = json.loads(dpapi(path.read_bytes(), False)) if path.exists() else None
if record:
    cert = x509.load_pem_x509_certificate(record['cert'].encode())
    if ip not in cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value.get_values_for_type(x509.IPAddress):
        record = None  # The new address requires fresh pairing.
    if now >= cert.not_valid_after_utc:
        record = None
if not record:
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, str(ip))])
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name)
            .public_key(key.public_key()).serial_number(x509.random_serial_number())
            .not_valid_before(now - timedelta(minutes=5)).not_valid_after(now + timedelta(days=1825))
            .add_extension(x509.SubjectAlternativeName([x509.IPAddress(ip)]), critical=False)
            .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
            .add_extension(x509.ExtendedKeyUsage([x509.ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
            .sign(key, hashes.SHA256()))
    record = dict(key=key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()).decode(),cert=cert.public_bytes(serialization.Encoding.PEM).decode(),grant=None)
    save(record)
fp = cert.fingerprint(hashes.SHA256()).hex()
qr = QrCodeWidget(f'director1|{ip}|{port}|{fp}', barWidth=320, barHeight=320, barLevel='M')
d = Drawing(320,320)
d.add(qr)
print(json.dumps(dict(**record,svg=renderSVG.drawToString(d))))
