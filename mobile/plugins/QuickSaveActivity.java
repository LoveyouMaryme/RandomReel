package com.randomreel.app;
import android.app.Activity;
import android.content.Intent;
import android.content.ClipData;
import android.os.Bundle;
import android.util.AtomicFile;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;
import java.util.regex.Matcher;
import org.json.JSONObject;
/** No React startup, no network, no navigation into the main activity. */
public final class QuickSaveActivity extends Activity {
    private static final Pattern REEL = Pattern.compile(
        "https://(?:(?:www|m)\\.)?instagram\\.com/reels?/([A-Za-z0-9_-]{1,64})(?=[/?#\\s]|$)", Pattern.CASE_INSENSITIVE);
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            Intent intent = getIntent();
            if (!Intent.ACTION_SEND.equals(intent.getAction())) return;
            CharSequence extra = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            String text = extra == null ? "" : extra.toString();
            // Some share sheets provide the text as ClipData rather than EXTRA_TEXT.
            if (text.trim().isEmpty()) {
                ClipData clip = intent.getClipData();
                if (clip != null && clip.getItemCount() > 0) {
                    ClipData.Item item = clip.getItemAt(0);
                    CharSequence shared = item.getText();
                    if (shared != null) text = shared.toString();
                    else if (item.getUri() != null && "https".equalsIgnoreCase(item.getUri().getScheme()))
                        text = item.getUri().toString();
                }
            }
            if (text.length() > 32000) text = text.substring(0, 32000);
            Matcher matcher = REEL.matcher(text);
            if (!matcher.find()) { toast("No Instagram reel link found"); return; }
            String code = matcher.group(1);
            File dir = new File(getFilesDir(), "sidebloom-intake");
            if (!dir.isDirectory() && !dir.mkdirs()) throw new java.io.IOException("Inbox unavailable");
            File target = new File(dir, code + ".json");
            if (target.isFile()) { toast("Already saved to SideBloom"); return; }
            String caption = text.replaceAll("https?://[^\\s]+", "").trim();
            if (caption.length() > 2000) caption = caption.substring(0, 2000);
            JSONObject item = new JSONObject();
            item.put("url", "https://www.instagram.com/reel/" + code + "/");
            item.put("text", caption);
            item.put("savedAt", System.currentTimeMillis());
            AtomicFile file = new AtomicFile(target);
            FileOutputStream stream = null;
            try {
                stream = file.startWrite();
                stream.write(item.toString().getBytes(StandardCharsets.UTF_8));
                file.finishWrite(stream);
                stream = null;
            } catch (Exception e) {
                if (stream != null) file.failWrite(stream);
                throw e;
            }
            try { IntakeJobs.enqueue(getApplicationContext(),code); } catch(Exception ignored) { /* Receipt remains saved for next launch. */ }
            toast("Saved to SideBloom!");
        } catch (Exception e) { toast("Couldn't save. Please try again."); }
        finally { finish(); }
    }
    private void toast(String text) { Toast.makeText(getApplicationContext(), text, Toast.LENGTH_SHORT).show(); }
}
