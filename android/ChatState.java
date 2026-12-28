package studio.director.mobile;

import java.util.ArrayList;
import java.util.HashMap;

// Only the UI thread owns the selection and draft map. Drafts live in memory only.
final class ChatState<T> {
    // Use the PC's elapsed time, then advance on the phone's monotonic clock.
    static final class ActivityClock {
        private String label="";
        private long start,seen;
        void clear(){label="";}
        void start(String phase,long elapsed,long now){
            label="thinking".equals(phase)?"正在思考":"executing".equals(phase)?"正在执行":"waiting".equals(phase)?"等待进度更新":"";
            start=now-Math.max(0,elapsed);seen=now;
        }
        String text(long now){
            if(now-seen>=10000)clear();
            if(label.isEmpty())return "";
            long sec=Math.max(0,(now-start)/1000);
            return "●  "+label+"  ·  "+(sec>=60?sec/60+" 分 ":"")+sec%60+" 秒";
        }
    }
    static final class Draft<T> {
        String text="";
        final ArrayList<T> parts=new ArrayList<>();
        boolean uncertain;
        void clear(){text="";parts.clear();uncertain=false;}
    }
    private final HashMap<String,Draft<T>> drafts=new HashMap<>();
    String active="", pending="";
    boolean ready;
    Draft<T> current=new Draft<>();
    // A delayed system recognizer result must not land in a different draft.
    boolean insertSpeech(Draft<T> owner,int cursor,String words){
        if(owner!=current||!pending.isEmpty()||active.isEmpty()||words==null||words.trim().isEmpty())return false;
        String text=owner.text;
        if(cursor<0||cursor>text.length())return false;
        owner.text=text.substring(0,cursor)+words+text.substring(cursor);
        return true;
    }
    boolean hasDraft(String id){
        Draft<T> d=drafts.get(id);
        return d!=null&&(!d.text.isEmpty()||!d.parts.isEmpty());
    }
    void select(String id){pending=id;ready=false;}
    void offline(){pending="";ready=false;}
    boolean accept(String id,boolean available,boolean restricted){
        // The computer's permission change supersedes an in-flight chat switch.
        if(restricted)offline();
        return accept(id,available);
    }
    boolean accept(String id,boolean available){
        if(id.isEmpty()||(!pending.isEmpty()&&!pending.equals(id)))return false;
        if(!id.equals(active)){
            active=id;
            current=drafts.computeIfAbsent(id,k->new Draft<>());
        }
        pending="";ready=available;return true;
    }
}
