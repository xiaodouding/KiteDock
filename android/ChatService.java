package studio.director.mobile;

import android.app.*;
import android.content.*;
import android.os.IBinder;
import android.widget.Toast;

// User-started remote messaging only. The main chat retains its single authenticated
// stream; no second login, boot receiver, wake lock or third-party push service.
public final class ChatService extends Service {
    private static final String LINK="director_link", EVENTS="director_events";
    private static final int RUNNING=10;
    static boolean running;
    private static NotificationManager manager(Context c){return c.getSystemService(NotificationManager.class);}
    static boolean allowed(Context c){
        NotificationManager nm=manager(c);
        NotificationChannel channel=nm.getNotificationChannel(EVENTS);
        return nm.areNotificationsEnabled()&&(channel==null||channel.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    private static Notification.Builder notice(Context c,String channel,String title,String body){
        Intent open=new Intent(c,Main.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap=PendingIntent.getActivity(c,0,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(c,channel).setSmallIcon(R.drawable.notify_chat)
            .setContentIntent(tap).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentTitle(title).setContentText(body);
    }
    @Override public IBinder onBind(Intent i){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int id){
        try{
            NotificationManager nm=manager(this);
            nm.createNotificationChannel(new NotificationChannel(LINK,"后台连接",NotificationManager.IMPORTANCE_LOW));
            nm.createNotificationChannel(new NotificationChannel(EVENTS,"回复、待确认和收件箱",NotificationManager.IMPORTANCE_DEFAULT));
            startForeground(RUNNING,notice(this,LINK,getString(R.string.app_name)+" · 后台消息已开启","点此返回聊天，右上角菜单可关闭").setOngoing(true).setShowWhen(false).build());
            running=true;
        }catch(RuntimeException e){
            Toast.makeText(this,"系统未允许后台连接，请检查通知和后台运行设置。",Toast.LENGTH_LONG).show();stopSelf();
        }
        return START_NOT_STICKY;
    }
    static void clear(Context c){
        for(int id:new int[]{Alerts.DONE,Alerts.ATTENTION,Alerts.FILE})manager(c).cancel(id);
    }
    static void clearAttention(Context c){manager(c).cancel(Alerts.ATTENTION);}
    static void alert(Context c,int mask){
        if(!running||mask==0||!allowed(c))return;
        if((mask&Alerts.ATTENTION)!=0)post(c,Alerts.ATTENTION,"有任务需要你确认","请查看电脑端的批准或输入请求");
        else if((mask&Alerts.DONE)!=0)post(c,Alerts.DONE,"当前聊天有新回复","本轮回复已完成，点此查看");
        if((mask&Alerts.FILE)!=0)post(c,Alerts.FILE,"电脑发来了文件","在聊天的 ＋ → 收件箱 中查看");
    }
    private static void post(Context c,int id,String title,String body){
        try{manager(c).notify(id,notice(c,EVENTS,title,body).setAutoCancel(true).build());}
        catch(SecurityException denied){/* Notification permission can change while locked. */}
    }
    @Override public void onDestroy(){running=false;clear(this);super.onDestroy();}
}
