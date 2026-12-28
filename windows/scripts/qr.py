"""KiteDock setup QR rendering and temporary, single-APK download."""
import base64, io, ipaddress, json, secrets, shutil, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from PIL import Image, ImageDraw
from reportlab.graphics.barcode.qr import QrCodeWidget

APK = Path(__file__).resolve().parent.parent / 'mobile' / 'KiteDock-1.9.3.apk'

def qr(text):
    code=QrCodeWidget(text,barLevel='M').qr
    code.make()
    n=code.getModuleCount()
    size=288
    step=size//(n+8)
    offset=(size-step*n)//2
    im=Image.new('RGB',(size,size),'white')
    draw=ImageDraw.Draw(im)
    for y in range(n):
        for x in range(n):
            if code.isDark(y,x):
                i,j=offset+x*step,offset+y*step
                draw.rectangle((i,j,i+step-1,j+step-1),fill='#0D2531')
    out=io.BytesIO();im.save(out,'PNG')
    return base64.b64encode(out.getvalue()).decode('ascii')

def serve(addr, lab=False):
    ip=str(addr.ip)
    ranges=['10.0.0.0/8','172.16.0.0/12','192.168.0.0/16'] if not lab else ['127.0.0.1/32']
    if not any(addr.network.subnet_of(ipaddress.ip_network(r)) for r in ranges):
        raise ValueError('Expected private LAN')
    route='/'+secrets.token_urlsafe(22)+'/'+APK.name
    end=time.monotonic()+600
    class Download(BaseHTTPRequestHandler):
        def log_message(self,*a): pass
        def do_HEAD(self):self.do_GET(False)
        def do_GET(self,body=True):
            if self.path!=route or self.headers.get('Host')!=host or time.monotonic()>=end:
                return self.send_error(404)
            self.send_response(200)
            self.send_header('Content-Type','application/vnd.android.package-archive')
            self.send_header('Content-Disposition',f'attachment; filename="{APK.name}"')
            self.send_header('Content-Length',str(APK.stat().st_size))
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            if body:
                with APK.open('rb') as f:shutil.copyfileobj(f,self.wfile)
    class Local(ThreadingHTTPServer):
        allow_reuse_address=False
        def verify_request(self,sock,client):
            sock.settimeout(15)
            return ipaddress.ip_address(client[0]) in addr.network
    with Local((ip,0),Download) as server:
        host=f'{ip}:{server.server_port}'
        url='http://'+host+route
        print(json.dumps({'png':qr(url),'url':url if lab else ''}),flush=True)
        stopped=threading.Event()
        def close_on_eof():
            sys.stdin.buffer.readline();stopped.set()
        threading.Thread(target=close_on_eof,daemon=True).start()
        server.timeout=.25
        while time.monotonic()<end and not stopped.is_set():server.handle_request()

if __name__=='__main__':
    msg=sys.stdin.buffer.readline().decode('ascii').strip()
    if sys.argv[1]=='pair':
        print(json.dumps({'png':qr(msg)}))
    else:
        serve(ipaddress.IPv4Interface(msg),sys.argv[1]=='lab')
