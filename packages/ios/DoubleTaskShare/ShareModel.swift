import Foundation
import LinkPresentation

/// What the share sheet is adding: the task's title, made from the shared text or link, and its day. It talks to
/// the server with the session the app keeps in the App Group; without a connection the task waits in
/// `SharedInbox` until the app sends it.
@Observable final class ShareModel {
    enum Day: String {
        case today, tomorrow
    }

    enum Phase {
        case editing, saving, savedOffline, signedOut
    }

    var title = ""
    var day: Day {
        didSet { Self.defaults?.set(day.rawValue, forKey: Self.dayKey) }
    }

    private(set) var phase: Phase
    /// Why the server refused the task.
    private(set) var error: String?
    /// Today and tomorrow as the server sees them, once they've loaded.
    private(set) var days: Days?

    /// The title made from what was shared, until it's edited.
    @ObservationIgnored private var draft = ""

    private static let defaults = UserDefaults(suiteName: SessionStore.appGroup)
    private static let dayKey = "shareDay"

    init() {
        day = Self.defaults?.string(forKey: Self.dayKey).flatMap(Day.init) ?? .tomorrow
        phase = SessionStore.token == nil ? .signedOut : .editing
    }

    var trimmed: String { title.trimmingCharacters(in: .whitespacesAndNewlines) }

    var canSave: Bool {
        phase == .editing && !trimmed.isEmpty && !isFull
    }

    // MARK: - What was shared

    /// Reads the shared items, then looks up the page's title when only a link came along.
    func load(_ items: [NSExtensionItem]) async {
        var texts: [String] = []
        var link: URL?
        for item in items {
            if let text = item.attributedContentText?.string { texts.append(text) }
            for provider in item.attachments ?? [] {
                if link == nil, provider.canLoadObject(ofClass: URL.self), let url = await Self.load(URL.self, from: provider), !url.isFileURL {
                    link = url
                } else if provider.canLoadObject(ofClass: String.self), let text = await Self.load(String.self, from: provider) {
                    texts.append(text)
                }
            }
        }
        setDraft(Self.compose(title: nil, texts: texts, link: link))

        async let days: Void = loadDays()
        if let link, texts.allSatisfy({ $0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }) {
            let provider = LPMetadataProvider()
            provider.timeout = 4
            if let pageTitle = try? await provider.startFetchingMetadata(for: link).title {
                setDraft(Self.compose(title: pageTitle, texts: [], link: link))
            }
        }
        await days
    }

    /// `loadObject` turns whatever the sharing app provided into a URL or a string; `loadItem` can't be told which.
    private static func load<T: _ObjectiveCBridgeable & Sendable>(_ type: T.Type, from provider: NSItemProvider) async -> T?
    where T._ObjectiveCType: NSItemProviderReading {
        await withCheckedContinuation { continuation in
            _ = provider.loadObject(ofClass: type) { object, _ in continuation.resume(returning: object) }
        }
    }

    /// Like the web app's share target: title, text and link, each once, as one line.
    private static func compose(title: String?, texts: [String], link: URL?) -> String {
        let url = link?.absoluteString ?? ""
        var parts = [title ?? ""] + texts
        // Many apps put the link inside the text already.
        if !texts.contains(where: { $0.contains(url) }) { parts.append(url) }
        var seen = Set<String>()
        let unique = parts
            .map { $0.split(whereSeparator: \.isNewline).joined(separator: " ").trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty && seen.insert($0).inserted }
        return String(unique.joined(separator: " — ").prefix(Limits.titleMax))
    }

    /// Fills in the title, unless it has been edited since.
    private func setDraft(_ next: String) {
        guard title == draft else { return }
        draft = next
        title = next
    }

    // MARK: - Days

    struct Days: Decodable {
        struct Board: Decodable {
            struct Item: Decodable {}
            let date: String
            /// Whether the plan for the day is still open: tasks added later are extras.
            let editable: Bool
            let lockAt: Double
            let tasks: [Item]
        }

        let today: Board
        let tomorrow: Board
    }

    private struct OverviewResponse: Decodable {
        let me: Days
    }

    private func loadDays() async {
        guard let response: OverviewResponse = try? await request("GET", "overview") else { return }
        days = response.me
    }

    private var board: Days.Board? {
        day == .today ? days?.today : days?.tomorrow
    }

    /// The day's date on the server's calendar, or the device's until that has loaded.
    private var date: String {
        if let board { return board.date }
        let today = DayKey.string(from: .now)
        return day == .today ? today : DayKey.adding(1, to: today)
    }

    private var isFull: Bool {
        (board?.tasks.count ?? 0) >= Limits.tasksPerDay
    }

    /// What adding it to that day means, given the plan deadline.
    var note: (text: String, symbol: String) {
        if isFull {
            return ("That day already has \(Limits.tasksPerDay) tasks, the most it can take.", "exclamationmark.circle")
        }
        let locked = !(board?.editable ?? (day == .tomorrow && Calendar.current.component(.hour, from: .now) < planDeadlineHour))
        switch (day, locked) {
        case (.tomorrow, false):
            let at = board.map { Date(timeIntervalSince1970: $0.lockAt / 1000).formatted(date: .omitted, time: .shortened) } ?? "10 PM"
            let count = board.map { $0.tasks.isEmpty ? "" : " \($0.tasks.count == 1 ? "1 task is" : "\($0.tasks.count) tasks are") on it so far." } ?? ""
            return ("Goes on tomorrow's plan, which locks at \(at).\(count)", "calendar.badge.clock")
        case (.today, false):
            return ("Goes on today's list.", "sun.max")
        case (_, true):
            return ("\(day == .today ? "Today's" : "Tomorrow's") plan is locked, so this becomes an extra: it won't count toward your streak.", "lock")
        }
    }

    // MARK: - Saving

    /// Adds the task. Returns true when it's on the server and the sheet can close.
    func save() async -> Bool {
        let title = String(trimmed.prefix(Limits.titleMax))
        guard canSave else { return false }
        let item = SharedInbox.Item(id: UUID().uuidString.lowercased(), date: date, title: title, createdAt: Date.now.timeIntervalSince1970 * 1000)
        phase = .saving
        error = nil
        do {
            let _: Ignored = try await request("POST", "tasks", body: ["id": item.id, "date": item.date, "title": item.title])
            return true
        } catch ShareError.offline {
            do {
                try SharedInbox.add(item)
                phase = .savedOffline
            } catch {
                self.error = "You're offline, and DoubleTask couldn't keep the task for later."
                phase = .editing
            }
        } catch ShareError.signedOut {
            phase = .signedOut
        } catch {
            self.error = error.localizedDescription
            phase = .editing
        }
        return false
    }

    // MARK: - Server

    private enum ShareError: LocalizedError {
        case offline, signedOut
        case server(String)

        var errorDescription: String? {
            switch self {
            case .offline: "You're offline."
            case .signedOut: "You're signed out."
            case let .server(message): message
            }
        }
    }

    private struct Ignored: Decodable {}

    private struct ServerMessage: Decodable {
        let message: String?
    }

    private func request<T: Decodable>(_ method: String, _ path: String, body: [String: Any]? = nil) async throws -> T {
        guard let base = SessionStore.apiUrl, let token = SessionStore.token else { throw ShareError.signedOut }
        var request = URLRequest(url: base.appending(path: "api/\(path)"))
        request.httpMethod = method
        request.timeoutInterval = 15
        request.setValue("native", forHTTPHeaderField: "X-DoubleTask-Client")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await URLSession.shared.data(for: request)
        } catch {
            throw ShareError.offline
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status == 401 { throw ShareError.signedOut }
        guard (200..<300).contains(status) else {
            let message = (try? JSONDecoder().decode(ServerMessage.self, from: data))?.message
            throw ShareError.server(message ?? "Something went wrong. Please try again.")
        }
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw ShareError.server("The server sent something unexpected. Is DoubleTask up to date?")
        }
    }
}
