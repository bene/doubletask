import Foundation
import Security

/// The signed-in session, shared by the app and its widgets through the `group.app.doubletask` App Group.
/// The session token lives in the keychain (App Groups double as keychain access groups); the server URL and
/// the widgets' last response live in the group's UserDefaults.
///
/// The keys are the ones the Capacitor app used, so people who update from it stay signed in.
nonisolated enum SessionStore {
    static let appGroup = "group.app.doubletask"

    private static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }
    private static let apiUrlKey = "apiUrl"
    private static let snapshotKey = "snapshot"

    /// The server the app is signed in to (or was last pointed at).
    static var apiUrl: URL? {
        get { defaults?.string(forKey: apiUrlKey).flatMap(URL.init(string:)) }
        set { defaults?.set(newValue?.absoluteString, forKey: apiUrlKey) }
    }

    static var token: String? {
        var query = tokenQuery
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let data = item as? Data else {
            return nil
        }
        return String(data: data, encoding: .utf8)
    }

    /// The widgets' last successful response, shown while the server can't be reached.
    static var snapshot: Data? {
        get { defaults?.data(forKey: snapshotKey) }
        set { defaults?.set(newValue, forKey: snapshotKey) }
    }

    static func save(apiUrl: URL, token: String) {
        self.apiUrl = apiUrl
        writeToken(token)
    }

    /// Signs out: forgets the token and the widgets' data, but keeps the server URL for the next sign-in.
    static func clear() {
        defaults?.removeObject(forKey: snapshotKey)
        writeToken(nil)
    }

    private static var tokenQuery: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "app.doubletask.session",
            kSecAttrAccessGroup as String: appGroup,
        ]
    }

    private static func writeToken(_ token: String?) {
        SecItemDelete(tokenQuery as CFDictionary)
        guard let token else { return }
        var item = tokenQuery
        item[kSecValueData as String] = Data(token.utf8)
        // Widgets refresh in the background, including while the phone is locked.
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(item as CFDictionary, nil)
    }
}
