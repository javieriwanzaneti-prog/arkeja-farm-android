package id.arkeja.farm.plugins;

import android.os.CancellationSignal;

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

import java.util.concurrent.Executor;

@CapacitorPlugin(name = "ArkejaGoogleAuth")
public class ArkejaGoogleAuthPlugin extends Plugin {
    private CredentialManager credentialManager;
    private Executor mainExecutor;

    @Override
    public void load() {
        credentialManager = CredentialManager.create(getContext());
        mainExecutor = command -> getActivity().runOnUiThread(command);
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
            getActivity(),
            request,
            new CancellationSignal(),
            mainExecutor,
            new androidx.credentials.CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse response) {
                    handleCredentialResponse(call, response);
                }

                @Override
                public void onError(GetCredentialException error) {
                    if (authorizedOnly && error instanceof NoCredentialException) {
                        requestGoogleCredential(call, webClientId, false);
                        return;
                    }
                    if (error instanceof GetCredentialCancellationException) {
                        call.reject("Login Google dibatalkan.", "LOGIN_CANCELLED");
                        return;
                    }
                    call.reject(
                        "Login Google gagal. Periksa koneksi dan layanan Google, lalu coba kembali.",
                        error.getClass().getSimpleName()
                    );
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

            JSObject result = new JSObject();
            result.put("idToken", idToken);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Respons kredensial Google tidak dapat dibaca.");
        }
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        ClearCredentialStateRequest request = new ClearCredentialStateRequest();
        credentialManager.clearCredentialStateAsync(
            request,
            new CancellationSignal(),
            mainExecutor,
            new androidx.credentials.CredentialManagerCallback<Void, ClearCredentialException>() {
                @Override
                public void onResult(Void result) {
                    call.resolve();
                }

                @Override
                public void onError(ClearCredentialException error) {
                    call.reject("Status kredensial Google perangkat tidak dapat dibersihkan.");
                }
            }
        );
    }
}
