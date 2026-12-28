package studio.director.mobile;

import java.io.File;
import java.io.IOException;
import java.util.UUID;

// Only cache files created by the camera flow have a Capture. Never delete picker URIs.
final class Capture {
    final File file;
    final boolean video;
    final String name;
    final ChatState.Draft<?> owner;
    volatile boolean writable=true;

    Capture(File cache,boolean video,ChatState.Draft<?> owner) throws IOException {
        this.video=video;this.owner=owner;
        File dir=new File(cache,"shots");
        if(!dir.isDirectory()&&!dir.mkdir())throw new IOException();
        name=UUID.randomUUID()+(video?".mp4":".jpg");
        file=new File(dir,name);
        if(!file.createNewFile())throw new IOException();
    }
    boolean matches(ChatState<?> state){
        return owner==state.current&&!state.active.isEmpty()&&state.pending.isEmpty()&&owner.parts.size()<Link.MAX_PARTS;
    }
    boolean validSize(){return validSize(file.length());} static boolean validSize(long n){return n>0&&n<=Link.LIMIT;}
}
