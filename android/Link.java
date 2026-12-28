package studio.director.mobile;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.cert.*;
import javax.net.ssl.*;
import org.json.*;

final class Link {
    final String origin,qr;
    private final boolean lab;
    private final byte[] pin=new byte[32];
    private volatile String endpoint;
    volatile String pc="",nonce="";
    private Tunnel tunnel;
    private boolean disposed;
    static volatile boolean supported=true;
    boolean remote(){return !origin.equals(endpoint);}
    synchronized void configure(String device,String salt){
        if(device.equals(pc)&&salt.equals(nonce))return;
        disconnectRemote();
        boolean valid=device.matches("[a-f0-9]{64}")&&salt.matches("[a-f0-9]{64}");
        pc=valid?device:"";nonce=valid?salt:"";
    }
    synchronized void disconnectRemote(){
        endpoint=origin;if(tunnel!=null){tunnel.close();tunnel=null;}
    }
    synchronized void dispose(){disposed=true;disconnectRemote();}
    // Probe without a token. Never replay a user request on the other path.
    void selectRoute(boolean wifi)throws Exception{
        boolean local=pc.isEmpty()||wifi&&lanReachable();
        synchronized(this){
            if(disposed)throw new IOException();
            if(local||pc.isEmpty()){disconnectRemote();return;}
            if(!supported||token==null)throw new IOException();
            if(tunnel==null){
                byte[] hash=MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.US_ASCII));
                javax.crypto.Mac mac=javax.crypto.Mac.getInstance("HmacSHA256");
                mac.init(new javax.crypto.spec.SecretKeySpec(hash,"HmacSHA256"));
                tunnel=new Tunnel(pc,mac.doFinal(("director/phone/1:"+nonce).getBytes(StandardCharsets.US_ASCII)),lab);
            }
            endpoint="https://127.0.0.1:"+tunnel.port();
        }
    }
    boolean lanReachable(){
        HttpsURLConnection c=null;
        try{
            c=open("probe",false,origin);c.setConnectTimeout(1100);c.setReadTimeout(1400);
            write(c,new JSONObject());return response(c).optBoolean("reachable");
        }catch(Exception e){return false;}finally{if(c!=null)c.disconnect();}
    }
    String token;
    volatile String pairId="";
    boolean hasSession(){return cookie!=null;}
    void expired(){cookie=null;}
    void resume()throws Exception {post("resume",new JSONObject().put("token",token));}
    final SSLSocketFactory tls;
    private volatile String cookie;
    static final long LIMIT=5L*1024*1024*1024;
    static final int BLOCK=4*1024*1024, MAX_PARTS=20;
    static class HttpError extends IOException {
        final int code;
        HttpError(int n){super("HTTP "+n);code=n;}
    }
    Link(String qr,boolean lab) throws Exception {
        this.qr=qr;this.lab=lab;
        String[] parts=qr.split("\\|",-1);
        if(parts.length!=4||!parts[0].equals("director1")||!parts[3].matches("[a-f0-9]{64}"))throw new IOException();
        String host=parts[1];
        if(lab){if(!host.equals("127.0.0.1")||!parts[2].equals("47862"))throw new IOException();}
        else if(!host.matches("(?:192\\.168|10\\.[0-9]{1,3}|172\\.(?:1[6-9]|2[0-9]|3[01]))\\.[0-9]{1,3}\\.[0-9]{1,3}")||!parts[2].equals("47882"))throw new IOException();
        for(String part:host.split("\\."))if(Integer.parseInt(part)>255||!String.valueOf(Integer.parseInt(part)).equals(part))throw new IOException();
        origin="https://"+host+":"+parts[2];
        endpoint=origin;for(int i=0;i<32;i++)pin[i]=(byte)Integer.parseInt(parts[3].substring(2*i,2*i+2),16);
        SSLContext context=SSLContext.getInstance("TLS");
        context.init(null,new TrustManager[]{new X509TrustManager(){
            public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
            public void checkClientTrusted(X509Certificate[] c,String a)throws CertificateException{throw new CertificateException();}
            public void checkServerTrusted(X509Certificate[] chain,String a)throws CertificateException{
                if(chain==null||chain.length<1)throw new CertificateException();
                chain[0].checkValidity();
                try{if(!MessageDigest.isEqual(pin,MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded())))throw new CertificateException("fingerprint mismatch");}
                catch(java.security.NoSuchAlgorithmException e){throw new CertificateException(e);}
            }
        }},null);tls=context.getSocketFactory();
    }
    private HttpsURLConnection open(String op,boolean file)throws Exception{
        return open(op,file,op.equals("pair")?origin:endpoint);
    }
    private HttpsURLConnection open(String op,boolean file,String base)throws Exception{
        URL url=new URL(base+"/"+op);
        HttpsURLConnection c=(HttpsURLConnection)url.openConnection(Proxy.NO_PROXY);
        // The original QR cert names the LAN address. Bind the alternate name to that exact same cert.
        if(!origin.equals(base))c.setHostnameVerifier((host,session)->{
            if(!host.equals(url.getHost()))return false;
            try{
                X509Certificate leaf=(X509Certificate)session.getPeerCertificates()[0];leaf.checkValidity();
                return MessageDigest.isEqual(pin,MessageDigest.getInstance("SHA-256").digest(leaf.getEncoded()));
            }catch(Exception invalid){return false;}
        });
        c.setSSLSocketFactory(tls);c.setInstanceFollowRedirects(false);c.setUseCaches(false);
        c.setConnectTimeout(7000);c.setReadTimeout(25000);c.setRequestMethod("POST");c.setDoOutput(true);
        c.setRequestProperty("Origin",base);c.setRequestProperty("Content-Type",file?"application/octet-stream":"application/json");
        c.setRequestProperty("Accept-Encoding","identity");if(cookie!=null&&!op.equals("probe"))c.setRequestProperty("Cookie",cookie);
        return c;
    }
    private static void check(HttpsURLConnection c)throws Exception{int status=c.getResponseCode();if(status!=200)throw new HttpError(status);}
    private static void write(HttpsURLConnection c,JSONObject payload)throws Exception{
        byte[] bytes=payload.toString().getBytes(StandardCharsets.UTF_8);c.setFixedLengthStreamingMode(bytes.length);
        try(OutputStream o=c.getOutputStream()){o.write(bytes);}check(c);
    }
    static BufferedReader reader(HttpsURLConnection c)throws Exception{return new BufferedReader(new InputStreamReader(c.getInputStream(),StandardCharsets.UTF_8));}
    private JSONObject response(HttpsURLConnection c)throws Exception{try(BufferedReader in=reader(c)){return new JSONObject(in.readLine());}}
    JSONObject post(String op,JSONObject payload)throws Exception{
        HttpsURLConnection c=open(op,false);
        try{write(c,payload);JSONObject body=response(c);if(op.equals("pair")||op.equals("resume")){
            if(op.equals("pair"))token=body.getString("token");
            if(token==null||!token.matches("[a-f0-9]{64}"))throw new IOException();
            pairId=body.getString("pairId");
            String header=c.getHeaderField("Set-Cookie");String value=header==null?"":header.split(";",2)[0];
            if(!value.matches("__Host-director=[a-f0-9]{64}"))throw new IOException();cookie=value;
        }return body;}finally{c.disconnect();}
    }
    String voice(byte[] pcm)throws Exception{
        HttpsURLConnection c=open("voice",true);
        try{
            c.setFixedLengthStreamingMode(pcm.length);
            try(OutputStream out=c.getOutputStream()){out.write(pcm);}
            check(c);return response(c).getString("text");
        }finally{c.disconnect();}
    }
    byte[] image(String thread,String id,boolean large,String window)throws Exception{
        HttpsURLConnection c=open("image",false);
        try{
            write(c,new JSONObject().put("threadId",thread).put("id",id).put("large",large).put("window",window));
            int size=c.getContentLength();if(size<1||size>8388608||!"image/jpeg".equals(c.getContentType()))throw new IOException();
            byte[] bytes=new byte[size];try(DataInputStream in=new DataInputStream(c.getInputStream())){in.readFully(bytes);}return bytes;
        }finally{c.disconnect();}
    }
    String submit(JSONObject message)throws Exception{
        try{return post("send",message).optString("delivery","");}
        catch(HttpError e){throw e;}
        catch(IOException|JSONException lost){
            // Only read the original receipt. A second send could duplicate a command.
            return post("receipt",new JSONObject().put("id",message.getString("id"))
                .put("threadId",message.getString("threadId"))).optString("delivery","");
        }
    }
    HttpsURLConnection stream()throws Exception{
        HttpsURLConnection c=open("stream",false);if(!pc.isEmpty())c.setReadTimeout(15000);
        try{write(c,new JSONObject());return c;}catch(Exception e){c.disconnect();throw e;}
    }
    interface Progress {void update(long bytes);}
    private static void retry(IOException e,int failures)throws Exception{
        if(failures>=3||e instanceof HttpError&&((HttpError)e).code!=429)throw e;
        Thread.sleep(800L*(failures+1));
    }
    // A retry reuses the exact transfer key, offset and bytes. Never retry a chat command here.
    private JSONObject chunk(String owner,String key,String name,long size,long offset,byte[] buf,int n,boolean last)throws Exception{
        for(int tries=0;;tries++){
            if(!owner.equals(pairId))throw new HttpError(409);
            HttpsURLConnection c=open("chunk",true);
            try{
                c.setRequestProperty("X-Pair-Id",owner);c.setRequestProperty("X-Transfer-Id",key);
                c.setRequestProperty("X-File-Name",URLEncoder.encode(name,"UTF-8").replace("+","%20"));
                c.setRequestProperty("X-Total",String.valueOf(size));
                if(n>0){c.setRequestProperty("X-Offset",String.valueOf(offset));c.setRequestProperty("X-Final",last?"1":"0");}
                c.setFixedLengthStreamingMode(n);
                try(OutputStream out=c.getOutputStream()){if(n>0)out.write(buf,0,n);}
                check(c);return response(c);
            }catch(IOException e){retry(e,tries);}finally{c.disconnect();}
        }
    }
    String upload(String name,InputStream src,long size,Progress progress)throws Exception{
        return upload(name,src,size,progress,java.util.UUID.randomUUID().toString());
    }
    String upload(String name,InputStream src,long size,Progress progress,String key)throws Exception{
        if(size>LIMIT)throw new HttpError(413);
        if(size<0)size=-1;
        String owner=pairId;
        JSONObject saved=chunk(owner,key,name,size,0,null,0,false);
        long resume=saved.getLong("offset"),offset=0;
        JSONArray hashes=saved.getJSONArray("hashes");
        MessageDigest sha=MessageDigest.getInstance("SHA-256");
        byte[] buf=new byte[size>0?(int)Math.min(BLOCK,size):BLOCK];
        PushbackInputStream in=new PushbackInputStream(src);
        while(true){
            int n=0;
            while(n<buf.length){int k=in.read(buf,n,buf.length-n);if(k<0)break;if(k==0)throw new IOException();n+=k;}
            int extra=in.read();if(extra>=0)in.unread(extra);
            boolean last=extra<0;long end=offset+n;
            if(end>LIMIT||end==LIMIT&&!last)throw new HttpError(413);
            if(n==0||size>0&&(end>size||last!=(end==size)))throw new IOException("size changed");
            JSONObject result=saved;
            if(offset<resume){
                // Reopening a picker URI may yield edited bytes. Verify the prefix locally, not over Wi-Fi.
                sha.update(buf,0,n);
                if(end>resume||!java.util.Base64.getEncoder().encodeToString(sha.digest()).equals(hashes.getString((int)(offset/BLOCK)))||
                        last!=(end==resume&&saved.has("id")))throw new HttpError(409);
            }else{
                result=chunk(owner,key,name,size,offset,buf,n,last);
                if(result.getLong("offset")!=end)throw new IOException("offset mismatch");
            }
            progress.update(end);offset=end;
            if(last)return result.getString("id");
        }
    }
    void download(JSONObject file,OutputStream out,Progress progress)throws Exception{
        long size=file.getLong("size"),offset=0,reported=0;
        if(size<1||size>LIMIT)throw new HttpError(413);
        byte[] buf=new byte[65536];String owner=pairId;int failures=0;
        while(offset<size){
            if(!owner.equals(pairId))throw new HttpError(409);
            HttpsURLConnection c=open("download",false);
            try{
                InputStream in;
                try{
                    write(c,new JSONObject().put("id",file.getString("id")).put("offset",offset));
                    if(c.getContentLengthLong()!=size-offset||!String.valueOf(offset).equals(c.getHeaderField("X-Offset")))throw new HttpError(409);
                    in=c.getInputStream();
                }catch(IOException e){retry(e,failures++);continue;}
                while(offset<size){
                    int n;
                    try{n=in.read(buf,0,(int)Math.min(size-offset,buf.length));if(n<=0)throw new EOFException();}
                    catch(IOException e){retry(e,failures++);break;}
                    // Destination writes are never retried: the provider could have written a prefix already.
                    out.write(buf,0,n);offset+=n;
                    if(offset-reported>=1024*1024||offset==size){progress.update(offset);reported=offset;}
                }
            }finally{c.disconnect();}
        }
    }
}