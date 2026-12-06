import UIKit
import UserNotifications

/// UIKit callbacks SwiftUI doesn't surface: APNs registration, notification taps and actions, and
/// home screen quick actions.
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    /// Set by the app once its model exists. Links that arrive before then wait in `pendingURL`.
    weak var model: AppModel? {
        didSet {
            guard let model, let url = pendingURL else { return }
            pendingURL = nil
            model.open(url)
        }
    }

    private var pendingURL: URL?

    /// SwiftUI owns `UIApplication.shared.delegate`, so the scene delegate finds us here.
    private(set) static weak var shared: AppDelegate?

    /// Buddy pushes carry an action to cheer straight back (see packages/worker/src/utils/apns.ts).
    nonisolated static let cheerAction = "cheer"

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        Self.shared = self
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        center.setNotificationCategories(Set(["💪", "👏"].map { emoji in
            UNNotificationCategory(
                identifier: "cheer:\(emoji)",
                actions: [UNNotificationAction(identifier: Self.cheerAction, title: "Send \(emoji)", options: [])],
                intentIdentifiers: []
            )
        }))
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        if let shortcut = options.shortcutItem { open(Self.url(for: shortcut)) }
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    // MARK: APNs

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        model?.system.didRegister(deviceToken: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        model?.system.didFailToRegister(error: error)
    }

    // MARK: Notifications

    /// In the foreground, buddy activity already shows as an in-app banner from the live stream.
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        let tag = notification.request.content.userInfo["tag"] as? String ?? ""
        if tag.hasPrefix("buddy-") || tag.hasPrefix("cheer-") { return [] }
        return [.banner, .list, .sound]
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let content = response.notification.request.content
        let category = content.categoryIdentifier
        let taskId = content.userInfo["taskId"] as? String
        let path = content.userInfo["url"] as? String ?? "/"

        if response.actionIdentifier == Self.cheerAction, category.hasPrefix("cheer:") {
            // Runs in the background, possibly before the app has a window: talk to the server directly.
            await Self.sendCheer(String(category.dropFirst("cheer:".count)), taskId: taskId)
        } else if response.actionIdentifier == UNNotificationDefaultActionIdentifier {
            await MainActor.run { open(URL(string: "doubletask:/" + path) ?? URL(string: "doubletask://today")!) }
        }
    }

    private nonisolated static func sendCheer(_ emoji: String, taskId: String?) async {
        guard let base = SessionStore.apiUrl, let token = SessionStore.token else { return }
        var request = URLRequest(url: base.appending(path: "api/cheer"))
        request.httpMethod = "POST"
        request.setValue("native", forHTTPHeaderField: "X-DoubleTask-Client")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        var body = ["emoji": emoji]
        if let taskId { body["taskId"] = taskId }
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        _ = try? await URLSession.shared.data(for: request)
    }

    // MARK: Links & quick actions

    func open(_ url: URL) {
        if let model { model.open(url) } else { pendingURL = url }
    }

    static func url(for shortcut: UIApplicationShortcutItem) -> URL {
        let page = shortcut.type.split(separator: ".").last.map(String.init) ?? "today"
        return URL(string: "doubletask://\(page)")!
    }
}

/// Quick actions on an app that's already running arrive here.
final class SceneDelegate: NSObject, UIWindowSceneDelegate {
    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        AppDelegate.shared?.open(AppDelegate.url(for: shortcutItem))
        completionHandler(true)
    }
}
