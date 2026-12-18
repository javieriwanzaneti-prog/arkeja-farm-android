package id.arkeja.farm.plugins;

import android.os.CancellationSignal;
import android.util.Base64;

import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.NoCredentialException;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.firebase.auth.AuthCredential;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.auth.GoogleAuthProvider;
import com.google.firebase.firestore.DocumentSnapshot;
import com.google.firebase.firestore.FieldPath;
import com.google.firebase.firestore.FieldValue;
import com.google.firebase.firestore.FirebaseFirestore;
import com.google.firebase.firestore.Query;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import java.util.UUID;

import java.util.concurrent.Executor;

@CapacitorPlugin(name = "ArkejaGoogleAuth")
public class ArkejaGoogleAuthPlugin extends Plugin {
    private CredentialManager credentialManager;
    private Executor mainExecutor;
    private FirebaseAuth firebaseAuth;

    @Override
    public void load() {
        credentialManager = CredentialManager.create(getContext());
        mainExecutor = command -> getActivity().runOnUiThread(command);
        firebaseAuth = FirebaseAuth.getInstance();
    }

    @PluginMethod
    public void getCurrentUser(PluginCall call) {
        FirebaseUser user = firebaseAuth.getCurrentUser();
        if (user == null) {
            JSObject result = new JSObject();
            result.put("user", (String) null);
            call.resolve(result);
            return;
        }
        call.resolve(userResult(user));
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        int clientIdResource = getContext().getResources().getIdentifier(
            "default_web_client_id", "string", getContext().getPackageName()
        );
        if (clientIdResource == 0) {
            call.reject("Konfigurasi OAuth Web Client ID tidak tersedia.");
            return;
        }
        String webClientId = getContext().getString(clientIdResource);
        if (webClientId == null || webClientId.trim().isEmpty()) {
            call.reject("Konfigurasi OAuth Web Client ID kosong.");
            return;
        }
        requestGoogleCredential(call, webClientId, true);
    }

    private void requestGoogleCredential(PluginCall call, String webClientId, boolean authorizedOnly) {
        GetGoogleIdOption option = new GetGoogleIdOption.Builder()
            .setServerClientId(webClientId)
            .setFilterByAuthorizedAccounts(authorizedOnly)
            .setAutoSelectEnabled(false)
            .build();
        GetCredentialRequest request = new GetCredentialRequest.Builder()
            .addCredentialOption(option)
            .build();
        credentialManager.getCredentialAsync(
            getActivity(), request, new CancellationSignal(), mainExecutor,
            new androidx.credentials.CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override public void onResult(GetCredentialResponse response) {
                    handleCredentialResponse(call, response);
                }
                @Override public void onError(GetCredentialException error) {
                    if (authorizedOnly && error instanceof NoCredentialException) {
                        requestGoogleCredential(call, webClientId, false);
                        return;
                    }
                    if (error instanceof GetCredentialCancellationException) {
                        call.reject("Login Google dibatalkan.", "LOGIN_CANCELLED");
                        return;
                    }
                    call.reject("Login Google gagal. Periksa koneksi dan layanan Google, lalu coba kembali.",
                        error.getClass().getSimpleName());
                }
            }
        );
    }

    private void handleCredentialResponse(PluginCall call, GetCredentialResponse response) {
        Credential credential = response.getCredential();
        if (!(credential instanceof CustomCredential)
            || !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
            call.reject("Google tidak mengembalikan kredensial ID Token yang valid.");
            return;
        }
        try {
            GoogleIdTokenCredential googleCredential =
                GoogleIdTokenCredential.createFrom(((CustomCredential) credential).getData());
            String idToken = googleCredential.getIdToken();
            if (idToken == null || idToken.trim().isEmpty()) {
                call.reject("Google ID Token kosong.");
                return;
            }
            AuthCredential firebaseCredential = GoogleAuthProvider.getCredential(idToken, null);
            firebaseAuth.signInWithCredential(firebaseCredential)
                .addOnCompleteListener(task -> {
                    if (!task.isSuccessful() || task.getResult() == null || task.getResult().getUser() == null) {
                        call.reject("Autentikasi Firebase gagal. Periksa konfigurasi provider Google dan koneksi.");
                        return;
                    }
                    call.resolve(userResult(task.getResult().getUser()));
                });
        } catch (Exception error) {
            call.reject("Respons kredensial Google tidak dapat diproses.");
        }
    }

    private JSObject userResult(FirebaseUser user) {
        JSObject result = new JSObject();
        JSObject data = new JSObject();
        data.put("uid", user.getUid());
        data.put("email", user.getEmail());
        data.put("displayName", user.getDisplayName());
        data.put("photoUrl", user.getPhotoUrl() == null ? null : user.getPhotoUrl().toString());
        data.put("emailVerified", user.isEmailVerified());
        result.put("user", data);
        return result;
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        firebaseAuth.signOut();
        ClearCredentialStateRequest request = new ClearCredentialStateRequest();
        credentialManager.clearCredentialStateAsync(
            request, new CancellationSignal(), mainExecutor,
            new androidx.credentials.CredentialManagerCallback<Void, ClearCredentialException>() {
                @Override public void onResult(Void result) { call.resolve(); }
                @Override public void onError(ClearCredentialException error) {
                    // Firebase session sudah diakhiri; kegagalan membersihkan chooser tidak membatalkan logout.
                    call.resolve();
                }
            }
        );
    }

    // Firestore bridge: UID selalu diambil dari FirebaseAuth, tidak pernah dari JavaScript.
    private static final String[] SYNC_STORES = {
        "commodities","varieties","fertilizers","pesticides","zpts","lands","seasons",
        "sops","sop_items","activities","monitorings","pests","incidences","irrigations",
        "harvests","costs","revenues","inventory","inv_tx","nutrition_hist","mixed_recipes"
    };

    private String requireAuthenticatedUid(PluginCall call) {
        FirebaseUser user = firebaseAuth.getCurrentUser();
        if (user == null || user.getUid() == null || user.getUid().trim().isEmpty()) {
            call.reject("Sinkronisasi memerlukan sesi Google yang aktif.", "AUTH_REQUIRED");
            return null;
        }
        return user.getUid();
    }

    private boolean isSyncStore(String store) {
        if (store == null) return false;
        for (String allowed : SYNC_STORES) if (allowed.equals(store)) return true;
        return false;
    }

    private String syncDocumentId(String store, String recordId) {
        byte[] raw = (store + String.valueOf((char) 0) + recordId).getBytes(StandardCharsets.UTF_8);
        return Base64.encodeToString(raw, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
    }

    private String deviceId() {
        android.content.SharedPreferences prefs =
            getContext().getSharedPreferences("arkeja_cloud_sync", android.content.Context.MODE_PRIVATE);
        String value = prefs.getString("device_id", null);
        if (value == null || value.trim().isEmpty()) {
            value = UUID.randomUUID().toString();
            prefs.edit().putString("device_id", value).apply();
        }
        return value;
    }

    @PluginMethod
    public void getSyncIdentity(PluginCall call) {
        FirebaseUser user = firebaseAuth.getCurrentUser();
        if (user == null) {
            call.reject("Sinkronisasi memerlukan sesi Google yang aktif.", "AUTH_REQUIRED");
            return;
        }
        JSObject result = new JSObject();
        result.put("uid", user.getUid());
        result.put("deviceId", deviceId());
        call.resolve(result);
    }

    @PluginMethod
    public void putSyncRecord(PluginCall call) {
        final String uid = requireAuthenticatedUid(call);
        if (uid == null) return;
        final String store = call.getString("store");
        final String recordId = call.getString("recordId");
        final String operationId = call.getString("operationId");
        final String operation = call.getString("operation");
        final long expectedRevision = call.getData().optLong("expectedRevision", -1L);
        final JSONObject payload = call.getData().optJSONObject("payload");
        if (!isSyncStore(store) || recordId == null || recordId.trim().isEmpty()
            || recordId.length() > 512 || operationId == null || operationId.trim().isEmpty()
            || operationId.length() > 160 || expectedRevision < 0
            || !("upsert".equals(operation) || "delete".equals(operation))
            || ("upsert".equals(operation) && payload == null)
            || ("delete".equals(operation) && call.getData().has("payload")
                && !call.getData().isNull("payload"))) {
            call.reject("Envelope sinkronisasi tidak valid.", "INVALID_SYNC_ENVELOPE");
            return;
        }
        if ("upsert".equals(operation)) {
            String payloadId = payload.optString("id", "");
            if (!recordId.equals(payloadId)) {
                call.reject("ID payload tidak cocok dengan ID record.", "INVALID_RECORD_ID");
                return;
            }
            if (payload.toString().getBytes(StandardCharsets.UTF_8).length > 900 * 1024) {
                call.reject("Record melebihi batas ukuran dokumen cloud.", "RECORD_TOO_LARGE");
                return;
            }
        }
        final String documentId = syncDocumentId(store, recordId);
        final com.google.firebase.firestore.DocumentReference reference =
            FirebaseFirestore.getInstance().collection("users").document(uid)
                .collection("records").document(documentId);
        final String device = deviceId();
        FirebaseFirestore.getInstance().runTransaction(transaction -> {
            DocumentSnapshot current = transaction.get(reference);
            if (current.exists() && operationId.equals(current.getString("lastOperationId"))) {
                return current.getLong("revision") == null ? 0L : current.getLong("revision"); // Retry jaringan: idempotent.
            }
            long currentRevision = current.exists() ? current.getLong("revision") == null
                ? 0L : current.getLong("revision") : 0L;
            if (currentRevision != expectedRevision) {
                throw new IllegalStateException("SYNC_REVISION_CONFLICT: revisi cloud berubah.");
            }
            Map<String, Object> data = new HashMap<>();
            data.put("schemaVersion", 1);
            data.put("store", store);
            data.put("recordId", recordId);
            data.put("operation", operation);
            data.put("payload", "upsert".equals(operation) ? payload : null);
            data.put("revision", currentRevision + 1L);
            data.put("updatedAt", FieldValue.serverTimestamp());
            data.put("updatedByDevice", device);
            data.put("deletedAt", "delete".equals(operation) ? FieldValue.serverTimestamp() : null);
            data.put("lastOperationId", operationId);
            transaction.set(reference, data);
            return currentRevision + 1L;
        }).addOnSuccessListener(revision -> {
            JSObject result = new JSObject();
            result.put("uid", uid);
            result.put("store", store);
            result.put("recordId", recordId);
            result.put("operationId", operationId);
            result.put("revision", revision);
            result.put("acknowledged", true);
            call.resolve(result);
        }).addOnFailureListener(error -> {
            String message = error.getMessage() == null ? "Firestore write gagal." : error.getMessage();
            call.reject(message, message.contains("SYNC_REVISION_CONFLICT")
                ? "SYNC_CONFLICT" : "FIRESTORE_WRITE_FAILED");
        });
    }

    @PluginMethod
    public void listSyncRecords(PluginCall call) {
        final String uid = requireAuthenticatedUid(call);
        if (uid == null) return;
        final int limit = Math.max(1, Math.min(200, call.getInt("limit", 100)));
        final String pageToken = call.getString("pageToken");
        final com.google.firebase.firestore.CollectionReference collection =
            FirebaseFirestore.getInstance().collection("users").document(uid).collection("records");
        final Query base = collection.orderBy(FieldPath.documentId()).limit(limit);
        if (pageToken == null || pageToken.trim().isEmpty()) {
            executeSyncPage(call, uid, base);
            return;
        }
        collection.document(pageToken).get().addOnSuccessListener(cursor -> {
            if (!cursor.exists()) {
                call.reject("Cursor halaman sinkronisasi tidak ditemukan.", "INVALID_PAGE_TOKEN");
                return;
            }
            executeSyncPage(call, uid, base.startAfter(cursor));
        }).addOnFailureListener(error ->
            call.reject("Gagal membaca cursor sinkronisasi.", "FIRESTORE_READ_FAILED"));
    }

    private void executeSyncPage(PluginCall call, String uid, Query query) {
        query.get().addOnSuccessListener(snapshot -> {
            JSONArray records = new JSONArray();
            String nextToken = null;
            for (DocumentSnapshot document : snapshot.getDocuments()) {
                Map<String, Object> data = document.getData();
                if (data == null) continue;
                JSObject item = new JSObject();
                item.put("documentId", document.getId());
                item.put("store", data.get("store"));
                item.put("recordId", data.get("recordId"));
                item.put("operation", data.get("operation"));
                item.put("payload", data.get("payload") == null ? JSONObject.NULL : new JSONObject((Map<?, ?>) data.get("payload")));
                item.put("revision", data.get("revision"));
                item.put("lastOperationId", data.get("lastOperationId"));
                item.put("updatedByDevice", data.get("updatedByDevice"));
                com.google.firebase.Timestamp updated = document.getTimestamp("updatedAt");
                com.google.firebase.Timestamp deleted = document.getTimestamp("deletedAt");
                item.put("updatedAt", updated == null ? JSONObject.NULL : isoTimestamp(updated.toDate()));
                item.put("deletedAt", deleted == null ? JSONObject.NULL : isoTimestamp(deleted.toDate()));
                records.put(item);
                nextToken = document.getId();
            }
            JSObject result = new JSObject();
            result.put("uid", uid);
            result.put("records", records);
            result.put("nextPageToken", snapshot.size() == 0 ? JSONObject.NULL : nextToken);
            result.put("hasMore", snapshot.size() == Math.max(1, Math.min(200, call.getInt("limit", 100))));
            call.resolve(result);
        }).addOnFailureListener(error ->
            call.reject("Gagal membaca data cloud.", "FIRESTORE_READ_FAILED"));
    }

    private String isoTimestamp(Date date) {
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        return format.format(date);
    }

}
