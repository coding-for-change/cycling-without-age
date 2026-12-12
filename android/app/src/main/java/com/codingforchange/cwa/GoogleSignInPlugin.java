package com.codingforchange.cwa;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

/**
 * Google refuses sign-ins inside the WebView, so the app signs in with Google's own sheet
 * (Credential Manager). Credential Manager asks for the website's client ID and issues the ID
 * token to it.
 */
@CapacitorPlugin(name = "GoogleSignIn")
public class GoogleSignInPlugin extends Plugin {

    @PluginMethod
    public void authorize(PluginCall call) {
        String clientId = call.getString("clientId", "");
        String nonce = call.getString("nonce", "");
        if (clientId.isEmpty() || nonce.isEmpty()) {
            call.reject("A client ID and a nonce are required", "FAILED");
            return;
        }

        GetCredentialRequest request = new GetCredentialRequest.Builder()
            .addCredentialOption(new GetSignInWithGoogleOption.Builder(clientId).setNonce(nonce).build())
            .build();

        CredentialManager.create(getContext()).getCredentialAsync(
            getActivity(),
            request,
            null,
            ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(@NonNull GetCredentialResponse response) {
                    resolveWithIdToken(call, response.getCredential());
                }

                @Override
                public void onError(@NonNull GetCredentialException error) {
                    boolean canceled = error instanceof GetCredentialCancellationException;
                    call.reject("Google sign-in did not finish", canceled ? "CANCELED" : "FAILED", error);
                }
            }
        );
    }

    private void resolveWithIdToken(PluginCall call, Credential credential) {
        if (!isGoogleIdToken(credential)) {
            call.reject("Google returned no ID token", "FAILED");
            return;
        }

        GoogleIdTokenCredential googleCredential;
        try {
            googleCredential = GoogleIdTokenCredential.createFrom(credential.getData());
        } catch (Exception unreadable) {
            // createFrom throws GoogleIdTokenParsingException, which its Kotlin source doesn't declare.
            call.reject("Google returned an unreadable ID token", "FAILED", unreadable);
            return;
        }

        JSObject result = new JSObject();
        result.put("idToken", googleCredential.getIdToken());
        call.resolve(result);
    }

    private static boolean isGoogleIdToken(Credential credential) {
        String type = credential.getType();
        return (
            credential instanceof CustomCredential &&
            (type.equals(GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) ||
                type.equals(GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_SIWG_CREDENTIAL))
        );
    }
}
