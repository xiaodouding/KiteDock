package studio.director.mobile;
import android.hardware.Camera;
import android.view.*;
import android.app.Activity;
import android.graphics.ImageFormat;
import android.os.SystemClock;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;

@SuppressWarnings("deprecation")
final class Scanner extends SurfaceView implements SurfaceHolder.Callback,Camera.PreviewCallback {
    interface Result {void scan(String text);}
    private Camera camera;
    private final Result result;
    private long last;
    private final QRCodeReader reader=new QRCodeReader();
    Scanner(Activity a,Result cb){super(a);result=cb;getHolder().addCallback(this);}
    public void surfaceCreated(SurfaceHolder h){
        try{
            int id=0;Camera.CameraInfo info=new Camera.CameraInfo();
            for(;id<Camera.getNumberOfCameras();id++){Camera.getCameraInfo(id,info);if(info.facing==Camera.CameraInfo.CAMERA_FACING_BACK)break;}
            camera=Camera.open(id);Camera.Parameters p=camera.getParameters();
            Camera.Size best=null;for(Camera.Size s:p.getSupportedPreviewSizes())if(s.width<=1280&&(best==null||s.width>best.width))best=s;
            if(best!=null)p.setPreviewSize(best.width,best.height);
            if(p.getSupportedFocusModes().contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE))p.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            p.setPreviewFormat(ImageFormat.NV21);camera.setParameters(p);
            camera.setDisplayOrientation((info.orientation-getDisplay().getRotation()*90+360)%360);
            camera.setPreviewDisplay(h);camera.setPreviewCallback(this);camera.startPreview();
        }catch(Exception e){stop();post(()->result.scan(null));}
    }
    public void onPreviewFrame(byte[] bytes,Camera c){
        long now=SystemClock.elapsedRealtime();if(c!=camera||now-last<280)return;last=now;
        try{Camera.Size s=c.getParameters().getPreviewSize();
            PlanarYUVLuminanceSource y=new PlanarYUVLuminanceSource(bytes,s.width,s.height,0,0,s.width,s.height,false);
            String v=reader.decode(new BinaryBitmap(new HybridBinarizer(y))).getText();if(v.startsWith("director1|")){stop();post(()->result.scan(v));}
        }catch(ReaderException ignored){}finally{reader.reset();}
    }
    void stop(){if(camera!=null){camera.setPreviewCallback(null);camera.release();camera=null;}}
    public void surfaceChanged(SurfaceHolder h,int f,int w,int t){}
    public void surfaceDestroyed(SurfaceHolder h){stop();}
}
