import SwiftUI
import UIKit

enum AppTab: Hashable {
    case today, plan, focus, progress, settings
}

/// Everything the app knows and does. Views read it from the environment; writes go through its methods,
/// which update the UI right away and reconcile with the server afterwards (as the web app's queries.ts does).
@Observable final class AppModel {
    enum Phase: Equatable {
        case launching, signedOut, onboarding, ready
    }

    // MARK: Session

    private(set) var phase: Phase = .launching
    private(set) var me: Me?
    /// Set after pairing during onboarding, until "Let's go": the "Stay in sync" step.
    var showsPairedWelcome = false
    let api: APIClient
    var serverURL: URL { api.baseURL }

    // MARK: Data

    var overview: Overview?
    var activity: [ActivityItem] = []
    var activityLoaded = false
    var series: [Series] = []
    var histories: [Who: History] = [:]
    /// Bumped whenever days change, so open day details reload.
    private(set) var daysVersion = 0
    private(set) var isOffline = false

    var unreadActivity: Int { activity.filter { !$0.read }.count }

    // MARK: Navigation

    var tab: AppTab = .today
    var todaySegment: Who = .me
    var showsActivity = false
    /// An invite opened from a link or a scanned code.
    var pendingInvite: String?
    /// Text shared into the app, waiting on the Plan tab.
    var planDraft: String?

    // MARK: Feedback

    let toasts = ToastCenter()
    /// Bumped to rain confetti.
    private(set) var confetti = 0

    @ObservationIgnored let system = SystemIntegration()
    @ObservationIgnored private let live = LiveEvents()
    @ObservationIgnored private var refreshLoop: Task<Void, Never>?

    static var defaultServerURL: URL {
        let configured = Bundle.main.object(forInfoDictionaryKey: "DoubleTaskAPIURL") as? String
        return configured.flatMap(URL.init(string:)) ?? URL(string: "https://doubletask.app")!
    }

    init() {
        #if DEBUG
        // For screenshots and UI checks: `SIMCTL_CHILD_DOUBLETASK_TOKEN=… xcrun simctl launch booted app.doubletask`.
        // `-` signs out.
        if let token = ProcessInfo.processInfo.environment["DOUBLETASK_TOKEN"], !token.isEmpty {
            // The cache belongs to whoever was signed in before.
            Cache.clear()
            if token == "-" {
                SessionStore.clear()
            } else {
                SessionStore.save(apiUrl: Self.defaultServerURL, token: token)
            }
        }
        #endif
        api = APIClient(baseURL: SessionStore.apiUrl ?? Self.defaultServerURL, token: SessionStore.token)
        api.onUnauthorized = { [weak self] in self?.sessionEnded() }
        live.onEvent = { [weak self] event in self?.handle(event) }
        system.model = self
    }

    // MARK: - Launch & refresh

    func launch() async {
        guard phase == .launching else { return }
        guard api.token != nil else { return setPhase(.signedOut) }
        // Show what we had last time right away, then catch up.
        if let cachedMe: Me = Cache.read("me"), let cachedOverview: Overview = Cache.read("overview") {
            me = cachedMe
            overview = cachedOverview
            updatePhase()
        }
        do {
            try await loadMe()
            didSignIn()
        } catch let error as APIError where error.isOffline && me != nil {
            isOffline = true
            updatePhase()
        } catch {
            if me == nil { setPhase(.signedOut) }
        }
    }

    /// Everything that comes with a session: live updates, data, push registration.
    private func didSignIn() {
        updatePhase()
        connectLive()
        Task { await refreshAll() }
        system.sessionStarted()
        refreshLoop?.cancel()
        // Day boundaries and plan locks move with the clock.
        refreshLoop = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(5 * 60))
                await self?.loadOverview()
            }
        }
    }

    func refreshAll() async {
        guard api.token != nil else { return }
        async let me: Void = loadMeQuietly()
        async let overview: Void = loadOverview()
        async let activity: Void = loadActivity()
        async let series: Void = loadSeries()
        _ = await (me, overview, activity, series)
        if tab == .progress {
            await loadHistory(.me)
            await loadHistory(.buddy)
        } else {
            histories = [:]
        }
    }

    func loadMe() async throws {
        let next: Me = try await api.get("/me")
        applyMe(next)
    }

    private func loadMeQuietly() async {
        try? await loadMe()
    }

    func loadOverview() async {
        guard api.token != nil else { return }
        do {
            let next: Overview = try await api.get("/overview")
            setOverview(next)
            isOffline = false
        } catch let error as APIError {
            isOffline = error.isOffline
        } catch {}
    }

    func loadActivity() async {
        guard api.token != nil else { return }
        if let list: [ActivityItem] = try? await api.get("/activity") {
            activity = list
            activityLoaded = true
        }
    }

    func loadSeries() async {
        guard api.token != nil else { return }
        if let list: [Series] = try? await api.get("/series") { series = list }
    }

    func loadHistory(_ who: Who) async {
        guard api.token != nil, who == .me || me?.buddy != nil else { return }
        if let history: History = try? await api.get("/history?who=\(who.rawValue)") { histories[who] = history }
    }

    func loadDay(_ who: Who, date: String) async throws -> DayBoard {
        try await api.get("/day?who=\(who.rawValue)&date=\(date)")
    }

    func setOverview(_ next: Overview) {
        overview = next
        Cache.write(next, as: "overview")
        system.overviewChanged(next)
    }

    func applyMe(_ next: Me) {
        let hadBuddy = me?.buddy != nil
        me = next
        Cache.write(next, as: "me")
        if !hadBuddy && next.buddy != nil && phase == .onboarding {
            showsPairedWelcome = true
            celebrate()
            Task { await loadOverview() }
        }
        updatePhase()
    }

    private func updatePhase() {
        guard let me else { return setPhase(.signedOut) }
        setPhase(me.buddy == nil || showsPairedWelcome ? .onboarding : .ready)
    }

    private func setPhase(_ next: Phase) {
        guard phase != next else { return }
        withAnimation(.smooth) { phase = next }
    }

    func finishOnboarding() {
        showsPairedWelcome = false
        tab = .today
        updatePhase()
        Task { await refreshAll() }
    }

    // MARK: - Scene

    func sceneBecameActive() {
        guard api.token != nil, phase != .launching else { return }
        connectLive()
        // The live stream doesn't survive suspension: catch up on anything we missed.
        Task { await refreshAll() }
    }

    func sceneEnteredBackground() {
        live.stop()
        system.reloadWidgets(now: true)
    }

    private func connectLive() {
        guard let token = api.token else { return }
        live.start(url: api.url("/api/events"), token: token)
    }

    // MARK: - Live events

    private func handle(_ event: ServerEvent) {
        switch event {
        case .hello:
            isOffline = false
            Task { await refreshAll() }
        case .tasks:
            daysVersion += 1
            Task {
                await loadOverview()
                await loadSeries()
                if !histories.isEmpty {
                    await loadHistory(.me)
                    await loadHistory(.buddy)
                }
            }
        case let .activity(item):
            activity.insert(item, at: 0)
            // During onboarding the screen itself celebrates the pairing.
            if phase == .ready || item.type != .paired { showToast(for: item) }
            if item.type == .paired || item.type == .unpaired {
                Task { await loadMeQuietly() }
            }
        case .buddy:
            Task {
                await loadMeQuietly()
                await loadOverview()
            }
        case let .presence(userId, online, lastSeenAt):
            guard var overview, var buddy = overview.buddy, buddy.user.id == userId else { return }
            buddy.online = online
            buddy.lastSeenAt = lastSeenAt
            overview.buddy = buddy
            self.overview = overview
        case .unknown:
            break
        }
    }

    private func showToast(for item: ActivityItem) {
        let copy = item.copy
        var toast = ToastCenter.Toast(icon: .emoji(copy.icon), title: copy.title, message: copy.body, duration: .seconds(6))
        if item.isCheerable {
            let emoji = item.type == .taskStarted ? "💪" : "👏"
            toast.action = .init(label: "Send \(emoji)") { [weak self] in
                self?.cheer(emoji, taskId: nil)
                self?.toasts.dismiss()
            }
        }
        toasts.show(toast)
        Haptics.soft()
    }

    // MARK: - Deep links

    /// `doubletask://join/ABC123`, `https://<server>/join/ABC123`, `doubletask://plan`, and the paths
    /// push notifications carry (`/plan`, `/?view=buddy`).
    func open(_ url: URL) {
        var segments = url.pathComponents.filter { $0 != "/" }
        if url.scheme == "doubletask", let host = url.host(), !host.isEmpty { segments.insert(host, at: 0) }
        let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []

        if segments.first == "join", segments.count > 1 {
            pendingInvite = segments[1].uppercased()
            return
        }
        guard phase == .ready else { return }
        showsActivity = false
        switch segments.first {
        case "plan":
            tab = .plan
            if let draft = query.first(where: { $0.name == "draft" })?.value, !draft.isEmpty {
                planDraft = String(draft.prefix(Limits.titleMax))
            }
        case "focus": tab = .focus
        case "progress": tab = .progress
        case "settings": tab = .settings
        case "activity": showsActivity = true
        case "buddy":
            tab = .today
            todaySegment = .buddy
        default:
            tab = .today
            if query.contains(where: { $0.name == "view" && $0.value == "buddy" }) { todaySegment = .buddy }
        }
    }

    // MARK: - Celebration

    func celebrate() {
        confetti += 1
        Haptics.success()
    }

    // MARK: - Ending a session

    /// The server no longer knows our session (signed out elsewhere, password reset).
    private func sessionEnded() {
        guard api.token != nil else { return }
        resetSession()
        toasts.show("You've been signed out", message: "Please sign in again.", symbol: "person.crop.circle.badge.exclamationmark")
    }

    func resetSession() {
        live.stop()
        refreshLoop?.cancel()
        api.token = nil
        SessionStore.clear()
        Cache.clear()
        system.sessionEnded()
        me = nil
        overview = nil
        activity = []
        activityLoaded = false
        series = []
        histories = [:]
        showsPairedWelcome = false
        tab = .today
        todaySegment = .me
        setPhase(.signedOut)
    }

    /// After sign-in or sign-up: keep the session for next launch and for the widgets.
    func startSession(token: String, me next: Me) {
        api.token = token
        SessionStore.save(apiUrl: api.baseURL, token: token)
        if next.buddy == nil { showsPairedWelcome = false }
        me = nil
        applyMe(next)
        didSignIn()
    }

    func setServer(_ url: URL) {
        api.baseURL = url
        SessionStore.apiUrl = url
    }
}

/// The last `me` and overview, so the app opens straight into your day, even offline.
enum Cache {
    private static var directory: URL {
        URL.cachesDirectory.appending(path: "session", directoryHint: .isDirectory)
    }

    static func read<T: Decodable>(_ name: String) -> T? {
        guard let data = try? Data(contentsOf: directory.appending(path: "\(name).json")) else { return nil }
        return try? JSONDecoder().decode(T.self, from: data)
    }

    static func write<T: Encodable>(_ value: T, as name: String) {
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try? JSONEncoder().encode(value).write(to: directory.appending(path: "\(name).json"), options: .atomic)
    }

    static func clear() {
        try? FileManager.default.removeItem(at: directory)
    }
}
