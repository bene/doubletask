import Foundation

/// The live connection to `GET /api/events` (server-sent events): task changes, buddy activity and presence.
/// While it's open, the server counts us as online and tells our buddy.
final class LiveEvents {
    var onEvent: ((ServerEvent) -> Void)?

    private var task: Task<Void, Never>?

    private let session: URLSession = {
        let config = URLSessionConfiguration.default
        // The server sends a comment every 25 seconds; anything quieter means the connection is gone.
        config.timeoutIntervalForRequest = 60
        config.timeoutIntervalForResource = 24 * 3600
        config.httpCookieStorage = nil
        return URLSession(configuration: config)
    }()

    var isRunning: Bool { task != nil }

    func start(url: URL, token: String) {
        stop()
        task = Task { [weak self] in
            var attempts = 0
            while !Task.isCancelled {
                do {
                    var request = URLRequest(url: url)
                    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
                    request.setValue("text/event-stream", forHTTPHeaderField: "Accept")
                    guard let session = self?.session else { return }
                    let (bytes, response) = try await session.bytes(for: request)
                    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                    // Signed out: the API client notices on its next request.
                    if status == 401 { return }
                    if status == 200 {
                        for try await line in bytes.lines where line.hasPrefix("data:") {
                            let json = line.dropFirst(5).trimmingCharacters(in: .whitespaces)
                            guard let event = try? JSONDecoder().decode(ServerEvent.self, from: Data(json.utf8)) else { continue }
                            if case .hello = event { attempts = 0 }
                            self?.onEvent?(event)
                        }
                    }
                } catch {
                    if Task.isCancelled { return }
                }
                // Back off while the server can't be reached; reconnect quickly after a clean close.
                attempts += 1
                try? await Task.sleep(for: .seconds(min(30, 1 << min(attempts, 5))))
            }
        }
    }

    func stop() {
        task?.cancel()
        task = nil
    }
}
