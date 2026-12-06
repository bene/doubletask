import ActivityKit
import SwiftUI
import UserNotifications
import WidgetKit

/// Everything outside the app's own window: push notifications, the app icon badge, home screen widgets
/// and the Live Activity.
@Observable final class SystemIntegration {
    @ObservationIgnored weak var model: AppModel?

    private(set) var notificationStatus: UNAuthorizationStatus = .notDetermined

    @ObservationIgnored private var widgetReload: Task<Void, Never>?
    @ObservationIgnored private var lastBadge: Int?

    private static let deviceTokenKey = "apnsDeviceToken"

    // MARK: - Session

    func sessionStarted() {
        Task {
            await refreshNotificationStatus()
            if notificationStatus == .authorized || notificationStatus == .provisional {
                UIApplication.shared.registerForRemoteNotifications()
            }
        }
        reloadWidgets(now: true)
    }

    func sessionEnded() {
        Task {
            for activity in Activity<FocusActivityAttributes>.activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }
        setBadge(0)
        WidgetCenter.shared.reloadAllTimelines()
    }

    func overviewChanged(_ overview: Overview) {
        setBadge(overview.me.today.tasks.filter { !$0.isDone }.count)
        reloadWidgets(now: false)
        syncLiveActivity(overview)
    }

    // MARK: - Widgets

    /// Widgets fetch their own data; this asks them to, a moment after the last change.
    func reloadWidgets(now: Bool) {
        widgetReload?.cancel()
        if now { return WidgetCenter.shared.reloadAllTimelines() }
        widgetReload = Task {
            try? await Task.sleep(for: .seconds(1.5))
            guard !Task.isCancelled else { return }
            WidgetCenter.shared.reloadAllTimelines()
        }
    }

    // MARK: - Badge

    /// Tasks left today on the app icon.
    private func setBadge(_ count: Int) {
        guard count != lastBadge else { return }
        lastBadge = count
        UNUserNotificationCenter.current().setBadgeCount(count)
    }

    // MARK: - Push notifications

    func refreshNotificationStatus() async {
        notificationStatus = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
    }

    /// Asks for permission (once) and registers with APNs. Returns whether notifications are on.
    @discardableResult func enableNotifications() async -> Bool {
        let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        await refreshNotificationStatus()
        if granted { UIApplication.shared.registerForRemoteNotifications() }
        return granted
    }

    /// The app was signed without the Push Notifications capability, as builds from a free (personal)
    /// development team are. Notifications can be allowed, but none will arrive.
    private(set) var pushUnavailable = false

    func didFailToRegister(error: Error) {
        let error = error as NSError
        // "no valid aps-environment entitlement string found for application"
        if error.domain == NSCocoaErrorDomain && error.code == 3000 { pushUnavailable = true }
        #if DEBUG
        print("[push] APNs registration failed: \(error.localizedDescription)")
        #endif
    }

    func didRegister(deviceToken: Data) {
        pushUnavailable = false
        let token = deviceToken.map { String(format: "%02x", $0) }.joined()
        UserDefaults.standard.set(token, forKey: Self.deviceTokenKey)
        guard let api = model?.api, api.token != nil else { return }
        Task {
            do {
                let _: Ignored = try await api.post("/push/apns/subscribe", ["token": token, "environment": Self.apnsEnvironment])
            } catch {
                #if DEBUG
                print("[push] Couldn't register the device: \(error.localizedDescription)")
                #endif
            }
        }
    }

    /// Stops pushes to this device for the account that's signing out.
    func unregisterPush() async {
        guard let token = UserDefaults.standard.string(forKey: Self.deviceTokenKey), let api = model?.api else { return }
        let _: Ignored? = try? await api.post("/push/apns/unsubscribe", ["token": token])
    }

    func sendTestNotification() async {
        guard let model else { return }
        do {
            let _: Ignored = try await model.api.post("/push/test")
        } catch {
            model.toasts.error(error)
        }
    }

    /// Debug builds are signed for the APNs sandbox, App Store and TestFlight builds for production.
    private static var apnsEnvironment: String {
        #if DEBUG
        "sandbox"
        #else
        "production"
        #endif
    }

    // MARK: - Live Activity

    /// While you work on a task, a Live Activity shows its timer on the Lock Screen and in the Dynamic Island.
    private func syncLiveActivity(_ overview: Overview) {
        let activities = Activity<FocusActivityAttributes>.activities
        let tasks = overview.me.today.tasks
        guard let current = tasks.first(where: \.isDoing), let startedAt = current.startedAt else {
            for activity in activities {
                Task { await activity.end(nil, dismissalPolicy: .immediate) }
            }
            return
        }

        let buddyTask = overview.buddy?.today.tasks.first(where: \.isDoing)
        let state = FocusActivityAttributes.ContentState(
            taskTitle: current.title,
            startedAt: Date(timeIntervalSince1970: startedAt / 1000),
            done: tasks.doneCount,
            total: tasks.count,
            buddyName: overview.buddy?.user.name,
            buddyTask: buddyTask?.title,
            buddyStartedAt: buddyTask?.startedAt.map { Date(timeIntervalSince1970: $0 / 1000) }
        )
        let content = ActivityContent(state: state, staleDate: nil)

        for activity in activities where activity.attributes.taskId != current.id {
            Task { await activity.end(nil, dismissalPolicy: .immediate) }
        }
        if let existing = activities.first(where: { $0.attributes.taskId == current.id }) {
            if existing.content.state != state {
                Task { await existing.update(content) }
            }
        } else if ActivityAuthorizationInfo().areActivitiesEnabled {
            _ = try? Activity.request(attributes: FocusActivityAttributes(taskId: current.id), content: content)
        }
    }
}
