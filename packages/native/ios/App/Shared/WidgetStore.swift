import Foundation
import Security

/// What the app hands to its home screen widgets, shared through the App Group.
/// The session token lives in the keychain (App Groups double as keychain access groups);
/// the API location and the last response live in the group's UserDefaults.
enum WidgetStore {
    static let appGroup = "group.app.doubletask"

    private static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }
    private static let apiUrlKey = "apiUrl"
    private static let snapshotKey = "snapshot"

    static var apiUrl: URL? {
        defaults?.string(forKey: apiUrlKey).flatMap(URL.init(string:))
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

    /// The last successful API response, shown while offline.
    static var snapshot: Data? {
        get { defaults?.data(forKey: snapshotKey) }
        set { defaults?.set(newValue, forKey: snapshotKey) }
    }

    static func saveSession(apiUrl: String, token: String) {
        defaults?.set(apiUrl, forKey: apiUrlKey)
        writeToken(token)
    }

    static func clearSession() {
        defaults?.removeObject(forKey: apiUrlKey)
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
