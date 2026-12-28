package studio.director.mobile;

import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;

// Capture only while the foreground recording button is active. No temporary files.
final class VoiceClip {
    private static final int RATE=16000;
    volatile boolean stopped,cancelled;
    void cancel(){cancelled=true;stopped=true;}
    interface Meter {void update(int seconds);}
    byte[] record(Meter meter) throws IOException {
        int channel=AudioFormat.CHANNEL_IN_MONO,format=AudioFormat.ENCODING_PCM_16BIT;
        int min=AudioRecord.getMinBufferSize(RATE,channel,format);
        if(min<=0)throw new IOException();
        AudioRecord input=new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,RATE,channel,format,Math.max(min,16000));
        try{
            if(input.getState()!=AudioRecord.STATE_INITIALIZED)throw new IOException();
            if(stopped)return new byte[0];
            input.startRecording();
            if(input.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)throw new IOException();
            ByteBuffer pcm=ByteBuffer.allocate(30*RATE*2).order(ByteOrder.LITTLE_ENDIAN);
            short[] samples=new short[800];int tick=-1;
            while(!stopped&&pcm.hasRemaining()){
                int seconds=pcm.position()/(2*RATE);
                if(seconds!=tick){meter.update(seconds);tick=seconds;}
                int n=input.read(samples,0,Math.min(samples.length,pcm.remaining()/2));
                if(n<=0)throw new IOException();
                for(int i=0;i<n;i++)pcm.putShort(samples[i]);
            }
            return Arrays.copyOf(pcm.array(),pcm.position());
        }finally{input.release();}
    }
}
