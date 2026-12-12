import AuthenticationServices
import Capacitor
import CryptoKit

/// Google refuses sign-ins inside the WebView, so the app signs in with Google in Apple's own
/// login browser. This is Google's flow for iOS apps: an authorization code protected by PKCE,
/// exchanged for an ID token (https://developers.google.com/identity/protocols/oauth2/native-app).
@objc(GoogleSignInPlugin)
public class GoogleSignInPlugin: CAPPlugin, CAPBridgedPlugin,
    ASWebAuthenticationPresentationContextProviding
{
    public let identifier = "GoogleSignInPlugin"
    public let jsName = "GoogleSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "authorize", returnType: CAPPluginReturnPromise)
    ]

    private static let tokenEndpoint = URL(string: "https://oauth2.googleapis.com/token")!

    private var activeCall: CAPPluginCall?
    private var activeSession: ASWebAuthenticationSession?

    @objc func authorize(_ call: CAPPluginCall) {
        guard
            let clientId = call.getString("clientId"), !clientId.isEmpty,
            let nonce = call.getString("nonce"), !nonce.isEmpty
        else {
            call.reject("A client ID and a nonce are required", "FAILED")
            return
        }
        let request = AuthorizationRequest(clientId: clientId, nonce: nonce)

        DispatchQueue.main.async {
            self.activeCall?.reject("Replaced by a newer sign-in", "CANCELED")
            self.activeSession?.cancel()

            let session = ASWebAuthenticationSession(
                url: request.url,
                callbackURLScheme: request.redirectScheme
            ) { callbackURL, error in
                DispatchQueue.main.async {
                    guard self.endSignIn(of: call) else { return }
                    self.finish(call, request: request, callbackURL: callbackURL, error: error)
                }
            }
            session.presentationContextProvider = self
            self.activeCall = call
            self.activeSession = session
            // start() answers false without a window to show on; the completion handler never runs then.
            if !session.start() {
                _ = self.endSignIn(of: call)
                call.reject("Could not open the Google sign-in", "FAILED")
            }
        }
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        bridge?.webView?.window ?? ASPresentationAnchor()
    }

    /// Ends the active sign-in if it is still `call`'s; a late answer from a replaced one is dropped.
    private func endSignIn(of call: CAPPluginCall) -> Bool {
        guard call === activeCall else { return false }
        activeCall = nil
        activeSession = nil
        return true
    }

    private func finish(
        _ call: CAPPluginCall,
        request: AuthorizationRequest,
        callbackURL: URL?,
        error: Error?
    ) {
        if let error {
            let canceled = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
            call.reject(error.localizedDescription, canceled ? "CANCELED" : "FAILED")
            return
        }

        let answer = callbackURL
            .flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false) }?
            .queryItems ?? []
        let field = { (name: String) in answer.first { $0.name == name }?.value }

        if field("error") == "access_denied" {
            call.reject("The user declined", "CANCELED")
            return
        }
        guard field("state") == request.state, let code = field("code") else {
            call.reject("Google answered without a matching state or a code", "FAILED")
            return
        }
        exchange(code, of: request, for: call)
    }

    /// iOS clients have no secret: the PKCE verifier proves that this app asked for the code.
    private func exchange(_ code: String, of request: AuthorizationRequest, for call: CAPPluginCall) {
        var tokenRequest = URLRequest(url: Self.tokenEndpoint)
        tokenRequest.httpMethod = "POST"
        tokenRequest.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        tokenRequest.httpBody = formEncoded([
            "grant_type": "authorization_code",
            "code": code,
            "client_id": request.clientId,
            "redirect_uri": request.redirectURI,
            "code_verifier": request.codeVerifier,
        ])

        URLSession.shared.dataTask(with: tokenRequest) { data, _, _ in
            let decoder = JSONDecoder()
            decoder.keyDecodingStrategy = .convertFromSnakeCase
            guard
                let data,
                let tokens = try? decoder.decode(TokenResponse.self, from: data)
            else {
                call.reject("Google returned no ID token", "FAILED")
                return
            }
            call.resolve(["idToken": tokens.idToken])
        }.resume()
    }
}

/// One sign-in: what goes to Google, and what Google's answer has to match.
private struct AuthorizationRequest {
    static let endpoint = URL(string: "https://accounts.google.com/o/oauth2/v2/auth")!

    let clientId: String
    let nonce: String
    let codeVerifier = randomURLSafeString()
    let state = randomURLSafeString()

    /// Google's iOS client `123-abc.apps.googleusercontent.com` answers on `com.googleusercontent.apps.123-abc`.
    var redirectScheme: String {
        "com.googleusercontent.apps."
            + clientId.replacingOccurrences(of: ".apps.googleusercontent.com", with: "")
    }

    var redirectURI: String { "\(redirectScheme):/oauth2redirect" }

    var url: URL {
        var components = URLComponents(url: Self.endpoint, resolvingAgainstBaseURL: false)!
        components.queryItems = [
            URLQueryItem(name: "client_id", value: clientId),
            URLQueryItem(name: "redirect_uri", value: redirectURI),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "scope", value: "openid email profile"),
            URLQueryItem(name: "code_challenge", value: codeChallenge(for: codeVerifier)),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "nonce", value: nonce),
            URLQueryItem(name: "prompt", value: "select_account"),
        ]
        return components.url!
    }
}

private struct TokenResponse: Decodable {
    let idToken: String
}

/// 32 random bytes; Swift's system generator is cryptographically secure on Apple platforms.
private func randomURLSafeString() -> String {
    base64URL(Data((0..<32).map { _ in UInt8.random(in: .min ... .max) }))
}

private func codeChallenge(for verifier: String) -> String {
    base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))
}

private func base64URL(_ data: Data) -> String {
    data.base64EncodedString()
        .replacingOccurrences(of: "+", with: "-")
        .replacingOccurrences(of: "/", with: "_")
        .replacingOccurrences(of: "=", with: "")
}

/// RFC 3986's unreserved characters stay as they are, everything else is percent-encoded.
private let unreserved = CharacterSet(
    charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~"
)

private func formEncoded(_ fields: [String: String]) -> Data {
    fields
        .map { name, value in
            "\(name)=\(value.addingPercentEncoding(withAllowedCharacters: unreserved) ?? value)"
        }
        .joined(separator: "&")
        .data(using: .utf8)!
}
