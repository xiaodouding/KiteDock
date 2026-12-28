package studio.director.mobile;

import org.json.JSONArray;
import org.json.JSONObject;

// Updated on every accepted main-chat frame, even while visible. Heartbeats and
// partial snapshots cannot erase the baseline or re-announce an old reply.
final class Alerts {
    static final int DONE=1, ATTENTION=2, FILE=4;
    private String chat="", done, waiting="", lastFile;
    int update(JSONObject data){
        int events=0;
        String active=data.optString("active");
        if(active.isEmpty())return 0;
        if(!active.equals(chat)){chat=active;done=null;waiting="";}
        JSONArray files=data.optJSONArray("files");
        if(files!=null){
            String newest=files.length()==0?"":files.optJSONObject(files.length()-1).optString("id");
            if(lastFile!=null&&!newest.isEmpty()&&!newest.equals(lastFile))events|=FILE;
            lastFile=newest;
        }
        if(!data.has("messages"))return events;
        if(data.has("done")){
            String next=data.optString("done");
            if(done!=null&&!next.isEmpty()&&!next.equals(done))events|=DONE;
            if(done==null||!next.isEmpty())done=next;
        }
        if(data.has("attention")){
            String next=data.optString("attention");
            if(!next.isEmpty()&&!next.equals(waiting))events|=ATTENTION;
            waiting=next;
        }
        return events;
    }
}
