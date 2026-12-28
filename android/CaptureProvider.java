package studio.director.mobile;

import android.content.*;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.util.concurrent.ConcurrentHashMap;

// Grant the camera only one opaque URI, not a directory or arbitrary paths.
public final class CaptureProvider extends ContentProvider {
    private static final ConcurrentHashMap<Uri,Capture> shots=new ConcurrentHashMap<>();
    static Uri register(Capture c){
        Uri uri=Uri.parse("content://studio.director.mobile.capture/"+c.name);
        shots.put(uri,c);return uri;
    }
    static void discard(Uri uri){
        Capture c=shots.remove(uri);
        if(c!=null)c.file.delete();
    }
    @Override public boolean onCreate(){
        // In-memory drafts do not survive process death. Drop orphaned camera cache only.
        File[] files=new File(getContext().getCacheDir(),"shots").listFiles();
        if(files!=null)for(File f:files)if(f.isFile()&&f.getName().matches("[a-f0-9-]{36}\\.(jpg|mp4)"))f.delete();
        return true;
    }
    @Override public String getType(Uri uri){
        Capture c=shots.get(uri);return c==null?null:c.video?"video/mp4":"image/jpeg";
    }
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        Capture c=shots.get(uri);
        if(c==null||!c.file.isFile()||(!c.writable&&!"r".equals(mode)))throw new FileNotFoundException();
        int flags=ParcelFileDescriptor.parseMode(mode)&~ParcelFileDescriptor.MODE_CREATE;
        return ParcelFileDescriptor.open(c.file,flags);
    }
    @Override public Cursor query(Uri uri,String[] cols,String s,String[] args,String order){
        Capture c=shots.get(uri);
        if(cols==null)cols=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
        MatrixCursor cur=new MatrixCursor(cols,1);
        if(c!=null){
            MatrixCursor.RowBuilder row=cur.newRow();
            for(String col:cols)row.add(OpenableColumns.DISPLAY_NAME.equals(col)?c.name:
                OpenableColumns.SIZE.equals(col)?Long.valueOf(c.file.length()):null);
        }
        return cur;
    }
    @Override public Uri insert(Uri uri,ContentValues v){throw new UnsupportedOperationException();}
    @Override public int delete(Uri uri,String s,String[] args){throw new UnsupportedOperationException();}
    @Override public int update(Uri uri,ContentValues v,String s,String[] args){throw new UnsupportedOperationException();}
}
