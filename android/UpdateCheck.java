package studio.director.mobile;

import java.io.InputStream;
import java.io.IOException;
import java.security.MessageDigest;

final class UpdateCheck {
    static boolean quark(String link){
        return link.matches("https://pan\\.quark\\.cn/s/[a-zA-Z0-9_-]{1,100}(?:\\?pwd=[a-zA-Z0-9]{1,16})?");
    }
    static boolean matches(InputStream stream,String expected)throws Exception{
        if(stream==null||!expected.matches("[a-f0-9]{64}"))throw new IOException();
        MessageDigest hash=MessageDigest.getInstance("SHA-256");
        byte[] b=new byte[65536];int count,total=0;
        while((count=stream.read(b))!=-1){
            if((total+=count)>256*1024*1024)throw new IOException();
            hash.update(b,0,count);
        }
        StringBuilder hex=new StringBuilder();
        for(byte n:hash.digest())hex.append(Integer.toHexString(256+(n&255)).substring(1));
        return expected.equals(hex.toString());
    }
}
